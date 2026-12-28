import type { StaffRole } from '@prisma/client';
import type { Stretch } from '@/lib/coverage';
import { addDays, type Day, toDate, toDay } from '@/lib/days';
import { shiftCost } from '@/lib/money';
import { paidMinutes } from '@/lib/rules';
import type { UserContext } from './trpc';
import { loadCoverage } from './week-view';

const TREND_BEFORE = 6;
const TREND_AFTER = 1;

export async function getOverview(ctx: UserContext, weekStart: Day) {
  const db = ctx.prisma;
  const first = addDays(weekStart, -7 * TREND_BEFORE);
  const last = addDays(weekStart, 7 * TREND_AFTER);
  const [locations, weeks, swaps, timeOff] = await Promise.all([
    db.location.findMany({ orderBy: { name: 'asc' } }),
    db.scheduleWeek.findMany({
      where: { weekStart: { gte: toDate(first), lte: toDate(last) } },
      include: { shifts: true },
    }),
    db.swapRequest.findMany({
      where: { status: 'AGREED' },
      orderBy: { createdAt: 'asc' },
      include: { requester: true, colleague: true },
    }),
    db.timeOff.findMany({
      where: { status: 'PENDING' },
      orderBy: { createdAt: 'asc' },
      include: { employee: true },
    }),
  ]);

  const totals = (locationId: string, start: Day) => {
    const week = weeks.find((w) => w.locationId === locationId && toDay(w.weekStart) === start);
    const assigned = (week?.shifts ?? []).filter((shift) => shift.employeeId !== null);
    let plannedMin = 0;
    let costCents = 0;
    for (const shift of assigned) {
      const paid = paidMinutes(shift);
      plannedMin += paid;
      costCents += shiftCost(paid, shift.rateCents ?? 0);
    }
    return {
      status: week?.status ?? null,
      openShifts: (week?.shifts.length ?? 0) - assigned.length,
      plannedMin,
      costCents,
    };
  };

  const places = await Promise.all(
    locations.map(async (location) => {
      const { coverage } = await loadCoverage(db, location.id, weekStart);
      const days = coverage.flatMap(({ role, days }) => days.map((day) => ({ role, ...day })));
      return {
        id: location.id,
        name: location.name,
        ...totals(location.id, weekStart),
        neededMin: days.reduce((sum, day) => sum + day.neededMin, 0),
        staffedMin: days.reduce((sum, day) => sum + day.staffedMin, 0),
        gaps: days.flatMap((day): Gap[] =>
          day.gaps.map((gap) => ({ role: day.role, day: day.day, ...gap })),
        ),
      };
    }),
  );

  return {
    places,
    trend: Array.from({ length: TREND_BEFORE + 1 + TREND_AFTER }, (_, i) => {
      const start = addDays(first, i * 7);
      return {
        weekStart: start,
        costs: locations.map((location) => ({
          locationId: location.id,
          costCents: totals(location.id, start).costCents,
        })),
      };
    }),
    pending: [
      ...swaps.map((swap) => ({
        id: swap.id,
        kind: 'swap' as const,
        who: swap.requester.name,
        what: swap.wanted
          ? `Swap with ${swap.colleague.name}`
          : `Hand over to ${swap.colleague.name}`,
        detail: swap.offered,
        createdAt: swap.createdAt,
      })),
      ...timeOff.map((off) => ({
        id: off.id,
        kind: 'time-off' as const,
        who: off.employee.name,
        what: 'Time off',
        firstDay: toDay(off.firstDay),
        lastDay: toDay(off.lastDay),
        createdAt: off.createdAt,
      })),
    ].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
  };
}
type Gap = Stretch & { role: StaffRole; day: Day };
