import type { z } from 'zod';
import { toInstant } from '@/lib/clock-time';
import { addDays, type Day, toDate, toDay } from '@/lib/days';
import { pluralize } from '@/lib/labels';
import { checkAssignment, type PlannedShift } from '@/lib/rules';
import { describeShift } from '@/lib/shift-text';
import type { copyInput } from '@/lib/validation';
import { type Actor, logChange } from './changes';
import { assertDraft, loadPeople, lockPeople, lockWeek, toPlanned } from './planning';
import { conflict, type Db, rulesBroken, write } from './trpc';

/** Makes a week visible to staff. From here on every change is logged. */
export function publishWeek(db: Db, locationId: string, weekStart: Day, actor: Actor) {
  return write(db, async (tx) => {
    const week = await lockWeek(tx, locationId, weekStart);
    assertDraft(week);
    const shifts = await tx.shift.findMany({
      where: { weekId: week.id },
      include: { week: { include: { location: true } } },
    });
    if (shifts.length === 0) conflict('There are no shifts to publish');

    // Contracts, roles and days off may have changed since the shifts were planned
    const people = await loadPeople(tx, weekStart);
    for (const shift of shifts) {
      const person = shift.employeeId ? people.get(shift.employeeId) : undefined;
      if (!person) continue;
      const blocking = checkAssignment(person, toPlanned(shift)).filter((issue) => issue.blocking);
      if (blocking.length > 0) {
        rulesBroken(
          `${person.name}, ${describeShift({ ...shift, day: toDay(shift.day) }, week.location.name)}: ` +
            blocking.map((issue) => issue.message).join('. '),
          blocking,
        );
      }
    }
    const published = await tx.scheduleWeek.update({
      where: { id: week.id },
      data: { status: 'PUBLISHED', publishedAt: actor.now },
    });
    await logChange(
      tx,
      published,
      actor,
      'PUBLISHED',
      `Published with ${pluralize(shifts.length, 'shift')}`,
    );
    return { shifts: shifts.length };
  });
}

/**
 * Fills a draft with the shifts of the week before. Wall clock times are kept, so the instants
 * are worked out again. Whoever cannot take their shift this time leaves it open.
 */
export function copyPreviousWeek(db: Db, input: z.output<typeof copyInput>) {
  const { locationId, weekStart, replace } = input;
  return write(db, async (tx) => {
    const week = await lockWeek(tx, locationId, weekStart);
    assertDraft(week);
    const existing = await tx.shift.count({ where: { weekId: week.id } });
    if (existing > 0 && !replace) {
      conflict(`This week already has ${pluralize(existing, 'shift')}`);
    }
    const source = await tx.shift.findMany({
      where: { week: { locationId, weekStart: toDate(addDays(weekStart, -7)) } },
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
    });
    if (source.length === 0) conflict('The week before has no shifts');

    const closures = await tx.closure.findMany({
      where: { locationId, day: { gte: toDate(weekStart), lte: toDate(addDays(weekStart, 6)) } },
    });
    const closed = new Set(closures.map((closure) => toDay(closure.day)));
    await tx.shift.deleteMany({ where: { weekId: week.id } });
    await lockPeople(
      tx,
      source.map((shift) => shift.employeeId),
    );
    const people = await loadPeople(tx, weekStart);

    const leftOpen: { shift: string; person: string; reason: string }[] = [];
    let skipped = 0;
    const rows = source.flatMap((shift, index) => {
      const day = addDays(toDay(shift.day), 7);
      if (closed.has(day)) {
        skipped += 1;
        return [];
      }
      const planned: PlannedShift = {
        id: `copy-${index}`,
        day,
        startsAt: toInstant(day, shift.startMin, week.location.timeZone),
        endsAt: toInstant(day, shift.endMin, week.location.timeZone),
        breakMin: shift.breakMin,
        role: shift.role,
        place: week.location.name,
        zone: week.location.timeZone,
      };
      const person = shift.employeeId ? people.get(shift.employeeId) : undefined;
      const blocking = person
        ? checkAssignment(person, planned).filter((issue) => issue.blocking)
        : [];
      const taken = person && blocking.length === 0 ? person : null;
      if (taken) taken.shifts.push(planned);
      if (person && !taken) {
        leftOpen.push({
          shift: describeShift({ ...shift, day }, week.location.name),
          person: person.name,
          reason: blocking.map((issue) => issue.message).join('. '),
        });
      }
      return [
        {
          weekId: week.id,
          employeeId: taken?.id ?? null,
          rateCents: taken?.rateCents ?? null,
          role: shift.role,
          day: toDate(day),
          startMin: shift.startMin,
          endMin: shift.endMin,
          breakMin: shift.breakMin,
          startsAt: planned.startsAt,
          endsAt: planned.endsAt,
        },
      ];
    });
    await tx.shift.createMany({ data: rows });
    return { copied: rows.length, skipped, leftOpen };
  });
}
