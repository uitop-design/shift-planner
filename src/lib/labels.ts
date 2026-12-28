import type { StaffRole, SwapStatus, TimeOffStatus, TimeOffType } from '@prisma/client';

export const ROLES: StaffRole[] = ['LEAD', 'BAKER', 'BARISTA', 'COUNTER'];

export const ROLE_LABELS: Record<StaffRole, string> = {
  LEAD: 'Shift lead',
  BAKER: 'Baker',
  BARISTA: 'Barista',
  COUNTER: 'Counter',
};

export const TIME_OFF_LABELS: Record<TimeOffType, string> = {
  VACATION: 'Vacation',
  SICK: 'Sick leave',
  PERSONAL: 'Personal',
};

export const TIME_OFF_STATUS_LABELS: Record<TimeOffStatus, string> = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  DECLINED: 'Declined',
  CANCELLED: 'Cancelled',
};

export const SWAP_STATUS_LABELS: Record<SwapStatus, string> = {
  ASKED: 'Waiting for colleague',
  AGREED: 'Waiting for manager',
  APPROVED: 'Approved',
  DECLINED: 'Declined',
  CANCELLED: 'Cancelled',
};

export function pluralize(count: number, word: string, plural = `${word}s`): string {
  return `${count} ${count === 1 ? word : plural}`;
}
