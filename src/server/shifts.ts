import type { Shift } from '@prisma/client';
import type { z } from 'zod';
import { formatEnd, formatMinutes, toInstant } from '@/lib/clock-time';
import { type Day, mondayOf, toDate, toDay } from '@/lib/days';
import { ROLE_LABELS } from '@/lib/labels';
import {
  checkAssignment,
  checkShift,
  type PlannedShift,
  paidMinutes,
  weekMinutes,
} from '@/lib/rules';
import { describeShift, shiftWhen } from '@/lib/shift-text';
import type {
  candidatesInput,
  createShiftInput,
  moveShiftInput,
  updateShiftInput,
} from '@/lib/validation';
import { type Actor, changedAt, logChange } from './changes';
import {
  assertAccepted,
  cancelSwaps,
  getLocation,
  loadPeople,
  lockPeople,
  lockWeek,
  type WeekWithPlace,
} from './planning';
import { badRequest, type Db, notFound, type Tx, write } from './trpc';

type Fields = Omit<z.output<typeof updateShiftInput>, 'id'>;

function plan(id: string, fields: Omit<Fields, 'accepted' | 'note' | 'employeeId'>, place: Place) {
  const planned: PlannedShift = {
    id,
    day: fields.day,
    startsAt: toInstant(fields.day, fields.startMin, place.timeZone),
    endsAt: toInstant(fields.day, fields.endMin, place.timeZone),
    breakMin: fields.breakMin,
    role: fields.role,
    place: place.name,
    zone: place.timeZone,
  };
  // Can only happen to very short shifts inside the hour that is skipped in spring
  if (planned.endsAt <= planned.startsAt) badRequest('These hours do not exist on that day');
  return planned;
}
type Place = { name: string; timeZone: string };

/** Checks the rules for the person who gets the shift and returns the columns to store. */
async function prepare(tx: Tx, week: WeekWithPlace, id: string, fields: Fields) {
  const weekStart = toDay(week.weekStart);
  if (mondayOf(fields.day) !== weekStart) badRequest('The day is outside of this week');
  const planned = plan(id, fields, week.location);
  let rateCents: number | null = null;
  let name: string | null = null;
  let issues = checkShift(planned);
  if (fields.employeeId) {
    const people = await loadPeople(tx, weekStart, { id: fields.employeeId });
    const person = people.get(fields.employeeId);
    if (!person) notFound('Person');
    issues = checkAssignment(person, planned);
    rateCents = person.rateCents;
    name = person.name;
  }
  assertAccepted(issues, fields.accepted);
  return {
    name,
    acceptedText: issues.length
      ? `Accepted: ${issues.map((issue) => issue.message).join('. ')}`
      : '',
    data: {
      employeeId: fields.employeeId,
      role: fields.role,
      day: toDate(fields.day),
      startMin: fields.startMin,
      endMin: fields.endMin,
      breakMin: fields.breakMin,
      startsAt: planned.startsAt,
      endsAt: planned.endsAt,
      rateCents,
      note: fields.note,
    },
  };
}

export function createShift(db: Db, input: z.output<typeof createShiftInput>, actor: Actor) {
  const { locationId, ...fields } = input;
  return write(db, async (tx) => {
    const week = await lockWeek(tx, locationId, mondayOf(fields.day));
    await lockPeople(tx, [fields.employeeId]);
    const { data, name, acceptedText } = await prepare(tx, week, '', fields);
    const shift = await tx.shift.create({
      data: { ...data, weekId: week.id, ...changedAt(week, actor) },
    });
    await logChange(
      tx,
      week,
      actor,
      'ADDED',
      `Added ${describeShift(fields, week.location.name)}`,
      [name ? `For ${name}` : 'Open shift', acceptedText].filter(Boolean).join('. '),
    );
    return { id: shift.id };
  });
}

/** Locks the week of a shift, then reads the shift again, now safe from other changes. */
async function lockShift(tx: Tx, id: string) {
  const found = await tx.shift.findUnique({ where: { id }, include: { week: true } });
  if (!found) notFound('Shift');
  const week = await lockWeek(tx, found.week.locationId, toDay(found.week.weekStart));
  const shift = await tx.shift.findUnique({ where: { id }, include: { employee: true } });
  if (!shift) notFound('Shift');
  return { week, shift };
}

type StoredShift = Shift & { employee: { name: string } | null };

function describeDifference(before: StoredShift, after: Fields, name: string | null): string[] {
  const parts: string[] = [];
  if (before.employeeId !== after.employeeId) {
    parts.push(`${name ?? 'Open shift'} instead of ${before.employee?.name ?? 'open shift'}`);
  }
  if (toDay(before.day) !== after.day) {
    parts.push(`Moved from ${shiftWhen({ ...before, day: toDay(before.day) })}`);
  } else {
    if (before.startMin !== after.startMin) {
      parts.push(
        `Start ${formatMinutes(after.startMin)} instead of ${formatMinutes(before.startMin)}`,
      );
    }
    if (before.endMin !== after.endMin) {
      parts.push(`End ${formatEnd(after.endMin)} instead of ${formatEnd(before.endMin)}`);
    }
  }
  if (before.role !== after.role) {
    parts.push(`${ROLE_LABELS[after.role]} instead of ${ROLE_LABELS[before.role].toLowerCase()}`);
  }
  if (before.breakMin !== after.breakMin) {
    parts.push(`Break ${after.breakMin} min instead of ${before.breakMin} min`);
  }
  if (before.note !== after.note) parts.push(after.note ? `Note: ${after.note}` : 'Note removed');
  return parts;
}

async function applyUpdate(
  tx: Tx,
  { week, shift }: { week: WeekWithPlace; shift: StoredShift },
  fields: Fields,
  actor: Actor,
) {
  await lockPeople(tx, [shift.employeeId, fields.employeeId]);
  const { data, name, acceptedText } = await prepare(tx, week, shift.id, fields);
  const difference = describeDifference(shift, fields, name);
  if (difference.length === 0) return { id: shift.id };

  const samePerson = shift.employeeId === fields.employeeId;
  await tx.shift.update({
    where: { id: shift.id },
    // The person keeps the rate the shift was planned with
    data: {
      ...data,
      rateCents: samePerson ? shift.rateCents : data.rateCents,
      ...changedAt(week, actor),
    },
  });
  const sameWork =
    samePerson &&
    toDay(shift.day) === fields.day &&
    shift.startMin === fields.startMin &&
    shift.endMin === fields.endMin &&
    shift.role === fields.role;
  if (!sameWork) await cancelSwaps(tx, [shift.id], 'The shift was changed', actor.now);
  await logChange(
    tx,
    week,
    actor,
    !samePerson && !fields.employeeId ? 'OPENED' : 'EDITED',
    `Changed ${describeShift(fields, week.location.name)}`,
    [...difference, acceptedText].filter(Boolean).join('. '),
  );
  return { id: shift.id };
}

export function updateShift(db: Db, input: z.output<typeof updateShiftInput>, actor: Actor) {
  const { id, ...fields } = input;
  return write(db, async (tx) => applyUpdate(tx, await lockShift(tx, id), fields, actor));
}

/** Drag and drop: another day of the same week or another person, the hours stay. */
export function moveShift(db: Db, input: z.output<typeof moveShiftInput>, actor: Actor) {
  return write(db, async (tx) => {
    const locked = await lockShift(tx, input.id);
    const { role, startMin, endMin, breakMin, note } = locked.shift;
    return applyUpdate(
      tx,
      locked,
      {
        role,
        startMin,
        endMin,
        breakMin,
        note,
        day: input.day,
        employeeId: input.employeeId,
        accepted: input.accepted,
      },
      actor,
    );
  });
}

export function removeShift(db: Db, id: string, actor: Actor) {
  return write(db, async (tx) => {
    const { week, shift } = await lockShift(tx, id);
    await cancelSwaps(tx, [id], 'The shift was removed', actor.now);
    await tx.shift.delete({ where: { id } });
    await logChange(
      tx,
      week,
      actor,
      'REMOVED',
      `Removed ${describeShift({ ...shift, day: toDay(shift.day) }, week.location.name)}`,
      shift.employee ? `Was planned for ${shift.employee.name}` : 'Was an open shift',
    );
    return { id };
  });
}

/** Everybody who could be asked, with what speaks against it. Used live by the shift dialog. */
export async function listCandidates(db: Db, input: z.output<typeof candidatesInput>) {
  const location = await getLocation(db, input.locationId);
  const planned = plan(input.shiftId ?? '', input, location);
  const weekStart: Day = mondayOf(input.day);
  const people = await loadPeople(db, weekStart, { roles: { isEmpty: false } });
  const rank = (issues: { blocking: boolean }[]) =>
    issues.some((issue) => issue.blocking) ? 2 : issues.length > 0 ? 1 : 0;
  return {
    openIssues: checkShift(planned),
    /** Real length, an hour more or less when the clocks change during the shift */
    paidMin: paidMinutes(planned),
    people: [...people.values()]
      .map((person) => ({
        id: person.id,
        name: person.name,
        place: person.homeName,
        isHome: person.homeLocationId === input.locationId,
        /** Hours of the week without this shift */
        otherMin: weekMinutes(
          person.shifts.filter((shift) => shift.id !== input.shiftId),
          input.day,
        ),
        contractMin: person.contractMinutes,
        issues: checkAssignment(person, planned),
      }))
      .sort(
        (a, b) =>
          rank(a.issues) - rank(b.issues) ||
          Number(b.isHome) - Number(a.isHome) ||
          a.name.localeCompare(b.name),
      ),
  };
}
