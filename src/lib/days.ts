/**
 * Calendar days without a time zone. Postgres `date` columns arrive as UTC midnight, so all
 * arithmetic here stays in UTC. Inputs and URLs use the YYYY-MM-DD form.
 */
export type Day = string;

const DAY_MS = 86_400_000;

export function toDate(day: Day): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

export function toDay(date: Date): Day {
  return date.toISOString().slice(0, 10);
}

export function addDays(day: Day, days: number): Day {
  return toDay(new Date(toDate(day).getTime() + days * DAY_MS));
}

/** Days from `a` to `b`, negative when `b` is earlier. */
export function daysBetween(a: Day, b: Day): number {
  return Math.round((toDate(b).getTime() - toDate(a).getTime()) / DAY_MS);
}

/** 1 for Monday to 7 for Sunday. */
export function weekdayOf(day: Day): number {
  return toDate(day).getUTCDay() || 7;
}

export function mondayOf(day: Day): Day {
  return addDays(day, 1 - weekdayOf(day));
}

export function weekDays(weekStart: Day): Day[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
}

/** ISO week number: the week belongs to the year that has its Thursday. */
export function weekNumber(day: Day): number {
  const thursday = addDays(mondayOf(day), 3);
  return Math.floor(daysBetween(`${thursday.slice(0, 4)}-01-01`, thursday) / 7) + 1;
}

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export function weekdayName(weekday: number): string {
  return WEEKDAYS[weekday - 1] ?? '';
}

const longFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const shortFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

export function formatDay(day: Day): string {
  return longFormat.format(toDate(day));
}

/** "28 Dec", for places where the year is clear. */
export function formatShortDay(day: Day): string {
  return shortFormat.format(toDate(day));
}

/** "Mon 28 Dec". */
export function formatWeekday(day: Day): string {
  return `${weekdayName(weekdayOf(day))} ${formatShortDay(day)}`;
}

export function formatDayRange(first: Day, last: Day): string {
  return first === last ? formatDay(first) : `${formatShortDay(first)} – ${formatDay(last)}`;
}
