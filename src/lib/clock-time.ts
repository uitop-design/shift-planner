import { type Day, toDate, toDay } from './days';

/**
 * Shift times are typed as wall clock minutes of the day the shift starts on. A shift that ends
 * after midnight keeps counting: 22:00 to 06:00 is 1320 to 1800. The matching instants are worked
 * out from the time zone of the location, so rest and paid hours stay right on DST nights and
 * between locations in different zones.
 */
export const DAY_MINUTES = 1440;

const MINUTE_MS = 60_000;
const formats = new Map<string, Intl.DateTimeFormat>();

function formatFor(zone: string): Intl.DateTimeFormat {
  let format = formats.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
    formats.set(zone, format);
  }
  return format;
}

/** Wall clock of an instant, written as if it was UTC so it can be subtracted. */
function wallMs(instant: number, zone: string): number {
  const parts = Object.fromEntries(
    formatFor(zone)
      .formatToParts(new Date(instant))
      .map((part) => [part.type, Number(part.value)]),
  ) as Record<string, number>;
  return Date.UTC(
    parts.year ?? 0,
    (parts.month ?? 1) - 1,
    parts.day ?? 1,
    parts.hour ?? 0,
    parts.minute ?? 0,
  );
}

function offsetAt(instant: number, zone: string): number {
  const whole = Math.floor(instant / MINUTE_MS) * MINUTE_MS;
  return wallMs(whole, zone) - whole;
}

/**
 * Instant of a wall clock time. When clocks go back the first of the two matching instants is
 * used; a time that is skipped in spring moves forward by the length of the gap.
 */
export function toInstant(day: Day, minutes: number, zone: string): Date {
  const wall = toDate(day).getTime() + minutes * MINUTE_MS;
  const before = offsetAt(wall - DAY_MINUTES * MINUTE_MS, zone);
  const after = offsetAt(wall + DAY_MINUTES * MINUTE_MS, zone);
  const early = wall - before;
  const late = wall - after;
  if (offsetAt(early, zone) !== before && offsetAt(late, zone) === after) return new Date(late);
  return new Date(early);
}

/** Calendar day of an instant in the given zone. */
export function dayIn(instant: Date, zone: string): Day {
  return toDay(new Date(wallMs(instant.getTime(), zone)));
}

export function minutesBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / MINUTE_MS);
}

/** "06:30". Minutes past midnight wrap around, 1800 is "06:00". */
export function formatMinutes(minutes: number): string {
  const wrapped = minutes % DAY_MINUTES;
  const hours = Math.floor(wrapped / 60);
  return `${String(hours).padStart(2, '0')}:${String(wrapped % 60).padStart(2, '0')}`;
}

/** End of a range: midnight itself reads better as 24:00 than as 00:00. */
export function formatEnd(minutes: number): string {
  return minutes === DAY_MINUTES ? '24:00' : formatMinutes(minutes);
}

export function formatRange(startMin: number, endMin: number): string {
  return `${formatMinutes(startMin)}–${formatEnd(endMin)}`;
}

/** "HH:MM" to minutes, null when unreadable. */
export function parseMinutes(text: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(text);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** An end that is not after the start belongs to the next day. */
export function endAfter(startMin: number, endMin: number): number {
  return endMin > startMin ? endMin : endMin + DAY_MINUTES;
}

/** "7.5 h", "38 h". Quarter hours are kept, anything finer is rounded. */
export function formatHours(minutes: number): string {
  return `${Number((minutes / 60).toFixed(2))} h`;
}

export function formatInstant(instant: Date, zone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(instant);
}
