import type { StaffRole } from '@prisma/client';
import { DAY_MINUTES } from './clock-time';
import { addDays, type Day, daysBetween, weekDays, weekdayOf } from './days';
import { ROLES } from './labels';

/** Handing over the counter takes a moment, so a short surplus is not reported. */
export const SURPLUS_TOLERANCE_MINUTES = 60;

export type Need = {
  role: StaffRole;
  weekday: number;
  startMin: number;
  endMin: number;
  count: number;
};
export type StaffedShift = {
  role: StaffRole;
  day: Day;
  startMin: number;
  endMin: number;
  assigned: boolean;
};

export type Stretch = { startMin: number; endMin: number; people: number };
export type DayCoverage = {
  day: Day;
  closed: boolean;
  /** Person-minutes asked for and how many of them are staffed */
  neededMin: number;
  staffedMin: number;
  gaps: Stretch[];
  surplus: Stretch[];
};
export type RoleCoverage = { role: StaffRole; days: DayCoverage[] };

type Block = { from: number; to: number; people: number };

/** People counted at one minute of the day. Blocks may start before 0 or end after 1440. */
function countAt(blocks: Block[], minute: number): number {
  return blocks.reduce(
    (sum, block) => (block.from <= minute && minute < block.to ? sum + block.people : sum),
    0,
  );
}

function pushStretch(list: Stretch[], startMin: number, endMin: number, people: number) {
  const last = list.at(-1);
  if (last && last.endMin === startMin && last.people === people) last.endMin = endMin;
  else list.push({ startMin, endMin, people });
}

/**
 * Compares needs with assigned shifts for every calendar day of a week, in the wall clock of the
 * location. Whatever runs past midnight counts on the day it falls on, so `shifts` has to include
 * the Sunday before the week. Open shifts do not cover anything.
 */
export function weekCoverage(
  weekStart: Day,
  needs: Need[],
  shifts: StaffedShift[],
  closedDays: Day[],
): RoleCoverage[] {
  return ROLES.map((role) => ({
    role,
    days: weekDays(weekStart).map((day) => {
      const closed = closedDays.includes(day);
      const demand: Block[] = [];
      if (!closed) {
        for (const start of [addDays(day, -1), day]) {
          if (closedDays.includes(start)) continue;
          const shift = daysBetween(day, start) * DAY_MINUTES;
          for (const need of needs) {
            if (need.role !== role || need.weekday !== weekdayOf(start)) continue;
            demand.push({
              from: need.startMin + shift,
              to: need.endMin + shift,
              people: need.count,
            });
          }
        }
      }
      const supply: Block[] = shifts
        .filter((shift) => shift.assigned && shift.role === role)
        .map((shift) => {
          const offset = daysBetween(day, shift.day) * DAY_MINUTES;
          return { from: shift.startMin + offset, to: shift.endMin + offset, people: 1 };
        });

      const points = new Set([0, DAY_MINUTES]);
      for (const block of [...demand, ...supply]) {
        for (const minute of [block.from, block.to]) {
          if (minute > 0 && minute < DAY_MINUTES) points.add(minute);
        }
      }
      const sorted = [...points].sort((a, b) => a - b);

      const result: DayCoverage = {
        day,
        closed,
        neededMin: 0,
        staffedMin: 0,
        gaps: [],
        surplus: [],
      };
      for (let i = 0; i + 1 < sorted.length; i += 1) {
        const from = sorted[i] as number;
        const to = sorted[i + 1] as number;
        const needed = countAt(demand, from);
        const staffed = countAt(supply, from);
        result.neededMin += needed * (to - from);
        result.staffedMin += Math.min(needed, staffed) * (to - from);
        if (staffed < needed) pushStretch(result.gaps, from, to, needed - staffed);
        if (staffed > needed && !closed) pushStretch(result.surplus, from, to, staffed - needed);
      }
      result.surplus = result.surplus.filter(
        (stretch) => stretch.endMin - stretch.startMin > SURPLUS_TOLERANCE_MINUTES,
      );
      return result;
    }),
  }));
}
