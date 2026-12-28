import { dayIn } from '@/lib/clock-time';
import type { Day } from '@/lib/days';

/** Zone of the head office. Decides which day and week the app opens on. */
export const OFFICE_ZONE = 'Europe/Madrid';

const clock = globalThis as unknown as { plannerClockOffset?: number };

/**
 * Current time. `PLANNER_NOW` moves the clock to a chosen moment when the server starts, from
 * there it runs on normally.
 */
export function now(): Date {
  if (clock.plannerClockOffset === undefined) {
    const start = process.env.PLANNER_NOW ? Date.parse(process.env.PLANNER_NOW) : Number.NaN;
    clock.plannerClockOffset = Number.isNaN(start) ? 0 : start - Date.now();
  }
  return new Date(Date.now() + clock.plannerClockOffset);
}

export function today(): Day {
  return dayIn(now(), OFFICE_ZONE);
}
