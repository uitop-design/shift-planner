import type { StaffRole } from '@prisma/client';
import { formatRange } from './clock-time';
import { type Day, formatWeekday } from './days';
import { ROLE_LABELS } from './labels';

type ShiftWords = { day: Day; startMin: number; endMin: number; role: StaffRole };

/** "Wed 30 Dec, 11:00–19:00". */
export function shiftWhen(shift: Omit<ShiftWords, 'role'>): string {
  return `${formatWeekday(shift.day)}, ${formatRange(shift.startMin, shift.endMin)}`;
}

/** "Wed 30 Dec, 11:00–19:00, counter at Harbour Street". Stored in logs and requests. */
export function describeShift(shift: ShiftWords, place: string): string {
  return `${shiftWhen(shift)}, ${ROLE_LABELS[shift.role].toLowerCase()} at ${place}`;
}
