import type { StaffRole } from '@prisma/client';
import {
  DAY_MINUTES,
  dayIn,
  formatEnd,
  formatHours,
  formatInstant,
  formatMinutes,
  minutesBetween,
  toInstant,
} from './clock-time';
import { addDays, type Day, formatDayRange, mondayOf, weekdayOf } from './days';
import { ROLE_LABELS } from './labels';

/** Hours off between the end of one shift and the start of the next. */
export const MIN_REST_MINUTES = 11 * 60;
/** Nobody is planned above this in one week, whatever the contract says. */
export const WEEK_LIMIT_MINUTES = 48 * 60;
/** A longer shift needs a break of at least `LONG_SHIFT_BREAK`. */
export const LONG_SHIFT_MINUTES = 6 * 60;
export const LONG_SHIFT_BREAK = 30;
export const MAX_SHIFT_MINUTES = 12 * 60;

export type IssueCode =
  | 'OVERLAP'
  | 'SHORT_REST'
  | 'NOT_QUALIFIED'
  | 'TIME_OFF'
  | 'WEEK_LIMIT'
  | 'OVER_CONTRACT'
  | 'UNAVAILABLE'
  | 'TIME_OFF_PENDING'
  | 'NO_BREAK';

const BLOCKING: IssueCode[] = ['OVERLAP', 'SHORT_REST', 'NOT_QUALIFIED', 'TIME_OFF', 'WEEK_LIMIT'];

export type Issue = { code: IssueCode; blocking: boolean; message: string };

export type PlannedShift = {
  id: string;
  day: Day;
  startsAt: Date;
  endsAt: Date;
  breakMin: number;
  role: StaffRole;
  place: string;
  zone: string;
};

export type PlannedPerson = {
  name: string;
  roles: StaffRole[];
  contractMinutes: number;
  /** Zone of the home location, used for days off and weekly unavailability */
  zone: string;
  shifts: PlannedShift[];
  timeOff: { firstDay: Day; lastDay: Day; approved: boolean }[];
  unavailability: { weekday: number; startMin: number; endMin: number; reason: string }[];
};

export function paidMinutes(shift: Pick<PlannedShift, 'startsAt' | 'endsAt' | 'breakMin'>): number {
  return minutesBetween(shift.startsAt, shift.endsAt) - shift.breakMin;
}

/** Paid minutes of the shifts that start in the week of `day`. */
export function weekMinutes(shifts: PlannedShift[], day: Day): number {
  const monday = mondayOf(day);
  return shifts
    .filter((shift) => mondayOf(shift.day) === monday)
    .reduce((sum, shift) => sum + paidMinutes(shift), 0);
}

function issue(code: IssueCode, message: string): Issue {
  return { code, blocking: BLOCKING.includes(code), message };
}

function overlaps(a: { startsAt: Date; endsAt: Date }, from: Date, to: Date): boolean {
  return a.startsAt < to && a.endsAt > from;
}

/** Rules about the shift alone. They also apply to open shifts. */
export function checkShift(shift: PlannedShift): Issue[] {
  const length = minutesBetween(shift.startsAt, shift.endsAt);
  if (length > LONG_SHIFT_MINUTES && shift.breakMin < LONG_SHIFT_BREAK) {
    return [
      issue('NO_BREAK', `${formatHours(length)} long with less than ${LONG_SHIFT_BREAK} min break`),
    ];
  }
  return [];
}

/**
 * Everything that speaks against giving `shift` to `person`, blocking issues first. The shift
 * itself may already be in the person's list, it is not compared with itself.
 */
export function checkAssignment(person: PlannedPerson, shift: PlannedShift): Issue[] {
  const issues: Issue[] = [];
  const others = person.shifts.filter((other) => other.id !== shift.id);

  if (!person.roles.includes(shift.role)) {
    issues.push(issue('NOT_QUALIFIED', `Not trained as ${ROLE_LABELS[shift.role].toLowerCase()}`));
  }

  const clash = others.find((other) => overlaps(other, shift.startsAt, shift.endsAt));
  if (clash) {
    issues.push(
      issue(
        'OVERLAP',
        `Already works at ${clash.place} from ${formatInstant(clash.startsAt, clash.zone)}`,
      ),
    );
  }

  const rests = others
    .filter((other) => other !== clash && !overlaps(other, shift.startsAt, shift.endsAt))
    .map((other) =>
      other.endsAt <= shift.startsAt
        ? minutesBetween(other.endsAt, shift.startsAt)
        : minutesBetween(shift.endsAt, other.startsAt),
    );
  const rest = Math.min(...rests);
  if (rest < MIN_REST_MINUTES) {
    issues.push(
      issue(
        'SHORT_REST',
        `Only ${formatHours(rest)} rest next to another shift, ${formatHours(MIN_REST_MINUTES)} needed`,
      ),
    );
  }

  for (const off of person.timeOff) {
    const from = toInstant(off.firstDay, 0, person.zone);
    const to = toInstant(addDays(off.lastDay, 1), 0, person.zone);
    if (!overlaps(shift, from, to)) continue;
    const days = formatDayRange(off.firstDay, off.lastDay);
    issues.push(
      off.approved
        ? issue('TIME_OFF', `Has time off, ${days}`)
        : issue('TIME_OFF_PENDING', `Asked for time off, ${days}`),
    );
  }

  const week = weekMinutes(others, shift.day) + paidMinutes(shift);
  if (week > WEEK_LIMIT_MINUTES) {
    issues.push(
      issue(
        'WEEK_LIMIT',
        `${formatHours(week)} this week, the limit is ${formatHours(WEEK_LIMIT_MINUTES)}`,
      ),
    );
  } else if (week > person.contractMinutes) {
    issues.push(
      issue(
        'OVER_CONTRACT',
        `${formatHours(week)} this week with a ${formatHours(person.contractMinutes)} contract`,
      ),
    );
  }

  const block = findUnavailability(person, shift);
  if (block) {
    const reason = block.reason ? ` (${block.reason})` : '';
    issues.push(
      issue(
        'UNAVAILABLE',
        `Not available ${formatMinutes(block.startMin)}–${formatEnd(block.endMin)}${reason}`,
      ),
    );
  }

  issues.push(...checkShift(shift));
  return issues.sort((a, b) => Number(b.blocking) - Number(a.blocking));
}

function findUnavailability(person: PlannedPerson, shift: PlannedShift) {
  const last = dayIn(shift.endsAt, person.zone);
  for (let day = dayIn(shift.startsAt, person.zone); day <= last; day = addDays(day, 1)) {
    const block = person.unavailability.find(
      (entry) =>
        entry.weekday === weekdayOf(day) &&
        overlaps(
          shift,
          toInstant(day, entry.startMin, person.zone),
          entry.endMin === DAY_MINUTES
            ? toInstant(addDays(day, 1), 0, person.zone)
            : toInstant(day, entry.endMin, person.zone),
        ),
    );
    if (block) return block;
  }
  return null;
}
