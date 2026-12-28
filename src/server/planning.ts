import type { Location, Prisma, ScheduleWeek, Shift } from '@prisma/client';
import { type Day, toDate, toDay } from '@/lib/days';
import type { Issue, PlannedPerson, PlannedShift } from '@/lib/rules';
import { conflict, type Db, notFound, rulesBroken, type Tx } from './trpc';

export type WeekWithPlace = ScheduleWeek & { location: Location };
type ShiftWithPlace = Shift & { week: { location: Location } };

export function toPlanned(shift: ShiftWithPlace): PlannedShift {
  return {
    id: shift.id,
    day: toDay(shift.day),
    startsAt: shift.startsAt,
    endsAt: shift.endsAt,
    breakMin: shift.breakMin,
    role: shift.role,
    place: shift.week.location.name,
    zone: shift.week.location.timeZone,
  };
}

export async function getLocation(db: Db | Tx, id: string) {
  const location = await db.location.findUnique({ where: { id } });
  if (!location) notFound('Location');
  return location;
}

/**
 * Finds or creates a week and locks its row. Every change of a week goes through this lock, so
 * publishing and editing cannot overlap. Lock order everywhere: weeks first, then people.
 */
export async function lockWeek(tx: Tx, locationId: string, weekStart: Day): Promise<WeekWithPlace> {
  await getLocation(tx, locationId);
  const key = { locationId, weekStart: toDate(weekStart) };
  await tx.scheduleWeek.createMany({ data: key, skipDuplicates: true });
  await tx.$queryRaw`
    SELECT "id" FROM "ScheduleWeek"
    WHERE "locationId" = ${locationId} AND "weekStart" = ${weekStart}::date FOR UPDATE`;
  return tx.scheduleWeek.findUniqueOrThrow({
    where: { locationId_weekStart: key },
    include: { location: true },
  });
}

/** Locks known weeks in one order, so two changes that touch the same weeks cannot deadlock. */
export async function lockWeeks(tx: Tx, ids: string[]) {
  await tx.$queryRaw`
    SELECT "id" FROM "ScheduleWeek" WHERE "id" = ANY(${ids}) ORDER BY "id" FOR UPDATE`;
}

/**
 * Locks people before their plan is checked. Two planners giving a shift to the same person in
 * different locations are handled one after the other.
 */
export async function lockPeople(tx: Tx, ids: (string | null)[]) {
  const known = [...new Set(ids.filter((id) => id !== null))];
  if (known.length === 0) return;
  await tx.$queryRaw`
    SELECT "id" FROM "Employee" WHERE "id" = ANY(${known}) ORDER BY "id" FOR UPDATE`;
}

export type LoadedPerson = PlannedPerson & {
  id: string;
  homeLocationId: string;
  homeName: string;
  rateCents: number;
};

/** People with everything the rules look at around one week, drafts of all locations included. */
export async function loadPeople(
  db: Db | Tx,
  weekStart: Day,
  where: Prisma.EmployeeWhereInput = {},
): Promise<Map<string, LoadedPerson>> {
  const from = toDate(weekStart).getTime();
  const day = 86_400_000;
  // Two days around the week are enough to see rest times and shifts past midnight
  const range = { gte: new Date(from - 2 * day), lte: new Date(from + 8 * day) };
  const people = await db.employee.findMany({
    where,
    orderBy: { name: 'asc' },
    include: {
      home: true,
      unavailability: true,
      shifts: {
        where: { day: range },
        orderBy: { startsAt: 'asc' },
        include: { week: { include: { location: true } } },
      },
      timeOff: {
        where: {
          status: { in: ['PENDING', 'APPROVED'] },
          firstDay: { lte: range.lte },
          lastDay: { gte: range.gte },
        },
      },
    },
  });
  return new Map(
    people.map((person) => [
      person.id,
      {
        id: person.id,
        name: person.name,
        homeLocationId: person.homeLocationId,
        homeName: person.home.name,
        rateCents: person.rateCents,
        roles: person.roles,
        contractMinutes: person.contractMinutes,
        zone: person.home.timeZone,
        shifts: person.shifts.map(toPlanned),
        timeOff: person.timeOff.map((off) => ({
          firstDay: toDay(off.firstDay),
          lastDay: toDay(off.lastDay),
          approved: off.status === 'APPROVED',
        })),
        unavailability: person.unavailability,
      },
    ]),
  );
}

/** Refuses blocking issues, and warnings the planner has not seen yet. */
export function assertAccepted(issues: Issue[], accepted: string[]) {
  const blocking = issues.filter((issue) => issue.blocking);
  if (blocking.length > 0) {
    rulesBroken(blocking.map((issue) => issue.message).join('. '), issues);
  }
  const unseen = issues.filter((issue) => !accepted.includes(issue.code));
  if (unseen.length > 0) {
    rulesBroken(`Confirm first: ${unseen.map((issue) => issue.message).join('. ')}`, issues);
  }
}

/** Open swap requests lose their meaning once one of their shifts changed. */
export function cancelSwaps(tx: Tx, shiftIds: string[], reason: string, at: Date) {
  return tx.swapRequest.updateMany({
    where: {
      status: { in: ['ASKED', 'AGREED'] },
      OR: [{ shiftId: { in: shiftIds } }, { wantedShiftId: { in: shiftIds } }],
    },
    data: { status: 'CANCELLED', decidedAt: at, decisionNote: reason },
  });
}

export function assertDraft(week: ScheduleWeek) {
  if (week.status !== 'DRAFT') conflict('This week is already published');
}
