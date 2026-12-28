import { formatInstant } from '@/lib/clock-time';
import { type StaffedShift, weekCoverage } from '@/lib/coverage';
import { addDays, type Day, mondayOf, toDate, toDay, weekDays } from '@/lib/days';
import { shiftCost } from '@/lib/money';
import { checkAssignment, checkShift, paidMinutes, weekMinutes } from '@/lib/rules';
import { getLocation, loadPeople, toPlanned } from './planning';
import { type Db, isManager, type UserContext } from './trpc';

/** Needs against assigned shifts. The Sunday before is read for shifts that run into Monday. */
export async function loadCoverage(db: Db, locationId: string, weekStart: Day) {
  const range = { gte: toDate(addDays(weekStart, -1)), lte: toDate(addDays(weekStart, 6)) };
  const [needs, shifts, closures] = await Promise.all([
    db.staffingNeed.findMany({ where: { locationId } }),
    db.shift.findMany({ where: { week: { locationId }, day: range } }),
    db.closure.findMany({ where: { locationId, day: range }, orderBy: { day: 'asc' } }),
  ]);
  const staffed: StaffedShift[] = shifts.map((shift) => ({
    role: shift.role,
    day: toDay(shift.day),
    startMin: shift.startMin,
    endMin: shift.endMin,
    assigned: shift.employeeId !== null,
  }));
  return {
    closures: closures.map(({ id, day, reason }) => ({ id, day: toDay(day), reason })),
    coverage: weekCoverage(
      weekStart,
      needs,
      staffed,
      closures.map((closure) => toDay(closure.day)),
    ),
  };
}

/**
 * The schedule grid. Managers get everything; staff only see published weeks, without wages,
 * hours of others, rule warnings or reasons for absence.
 */
export async function getWeek(ctx: UserContext, locationId: string, weekStart: Day) {
  const db = ctx.prisma;
  const manager = isManager(ctx.user);
  const location = await getLocation(db, locationId);
  const [week, people, { coverage, closures }, previousShifts] = await Promise.all([
    db.scheduleWeek.findUnique({
      where: { locationId_weekStart: { locationId, weekStart: toDate(weekStart) } },
      include: {
        shifts: {
          orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
          include: {
            week: { include: { location: true } },
            offers: { where: { status: { in: ['ASKED', 'AGREED'] } }, select: { id: true } },
            wanted: { where: { status: { in: ['ASKED', 'AGREED'] } }, select: { id: true } },
          },
        },
        changes: {
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          include: { actor: { select: { name: true } } },
        },
      },
    }),
    loadPeople(db, weekStart),
    loadCoverage(db, locationId, weekStart),
    db.shift.count({
      where: { week: { locationId, weekStart: toDate(addDays(weekStart, -7)) } },
    }),
  ]);
  const published = week?.status === 'PUBLISHED';
  const visible = manager || published;
  const shifts = visible ? (week?.shifts ?? []) : [];
  const publishedElsewhere = manager
    ? null
    : new Set(
        (
          await db.shift.findMany({
            where: { week: { weekStart: toDate(weekStart), status: 'PUBLISHED' } },
            select: { id: true },
          })
        ).map((shift) => shift.id),
      );

  const here = new Set(shifts.map((shift) => shift.employeeId));
  const own = new Set(shifts.map((shift) => shift.id));
  const days = weekDays(weekStart);
  const rows = [...people.values()]
    .filter((p) => here.has(p.id) || (p.homeLocationId === locationId && p.roles.length > 0))
    .sort(
      (a, b) =>
        Number(b.homeLocationId === locationId) - Number(a.homeLocationId === locationId) ||
        a.name.localeCompare(b.name),
    )
    .map((person) => ({
      id: person.id,
      name: person.name,
      roles: person.roles,
      visitorFrom: person.homeLocationId === locationId ? null : person.homeName,
      hours: manager
        ? {
            plannedMin: weekMinutes(person.shifts, weekStart),
            contractMin: person.contractMinutes,
          }
        : null,
      daysOff: days
        .map((day) => ({
          day,
          off: person.timeOff.find((off) => off.firstDay <= day && day <= off.lastDay),
        }))
        .flatMap(({ day, off }) =>
          off && (manager || off.approved) ? [{ day, approved: off.approved }] : [],
        ),
      elsewhere: person.shifts
        .filter((s) => mondayOf(s.day) === weekStart && !own.has(s.id))
        .filter((s) => !publishedElsewhere || publishedElsewhere.has(s.id))
        .map((s) => ({
          id: s.id,
          day: s.day,
          place: s.place,
          // In the zone of the grid, which can differ from the zone of that location
          from: formatInstant(s.startsAt, location.timeZone).slice(-5),
          to: formatInstant(s.endsAt, location.timeZone).slice(-5),
        })),
    }));

  let plannedMin = 0;
  let costCents = 0;
  const cards = shifts.map((shift) => {
    const planned = toPlanned(shift);
    const paid = paidMinutes(planned);
    const person = shift.employeeId ? people.get(shift.employeeId) : undefined;
    if (person) {
      plannedMin += paid;
      costCents += shiftCost(paid, shift.rateCents ?? 0);
    }
    const issues = person ? checkAssignment(person, planned) : checkShift(planned);
    return {
      id: shift.id,
      employeeId: shift.employeeId,
      role: shift.role,
      day: planned.day,
      startMin: shift.startMin,
      endMin: shift.endMin,
      breakMin: shift.breakMin,
      paidMin: paid,
      note: shift.note,
      changed: shift.changedAt !== null,
      inRequest: shift.offers.length + shift.wanted.length > 0,
      // Hours over the contract are shown once per person instead of on every shift
      issues: manager ? issues.filter((issue) => issue.code !== 'OVER_CONTRACT') : [],
    };
  });

  return {
    location,
    weekStart,
    status: week?.status ?? ('DRAFT' as const),
    publishedAt: week?.publishedAt ?? null,
    visible,
    canEdit: manager,
    people: rows,
    shifts: cards,
    closures,
    coverage: manager ? coverage : null,
    changes: manager
      ? (week?.changes ?? []).map(({ id, type, summary, detail, createdAt, actor }) => ({
          id,
          type,
          summary,
          detail,
          createdAt,
          actor: actor.name,
        }))
      : [],
    totals: manager ? { plannedMin, costCents } : null,
    previousShifts,
  };
}
