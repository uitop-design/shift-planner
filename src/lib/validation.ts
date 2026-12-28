import { StaffRole, TimeOffType } from '@prisma/client';
import { z } from 'zod';
import { DAY_MINUTES } from './clock-time';
import { weekdayOf } from './days';
import { MAX_SHIFT_MINUTES } from './rules';

const id = z.string().min(1).max(60);
const day = z.iso.date('Expected a date like 2026-12-28');
const monday = day.refine((value) => weekdayOf(value) === 1, 'Expected a Monday');
const note = z.string().trim().max(300);
const role = z.enum(StaffRole);
const weekday = z.number().int().min(1).max(7);
const startMin = z
  .number()
  .int()
  .min(0)
  .max(DAY_MINUTES - 1);
const endMin = z
  .number()
  .int()
  .min(1)
  .max(DAY_MINUTES * 2);

/** Codes of the warnings the planner saw and accepted. Blocking issues are never accepted. */
const accepted = z.array(z.string().max(40)).max(20).default([]);

export const idInput = z.object({ id });

export const weekInput = z.object({ locationId: id, weekStart: monday });
export const copyInput = weekInput.extend({ replace: z.boolean().default(false) });

const times = { day, role, startMin, endMin, breakMin: z.number().int().min(0).max(120) };

type Times = { startMin: number; endMin: number; breakMin: number };
const checkTimes = (value: Times, ctx: z.RefinementCtx) => {
  const length = value.endMin - value.startMin;
  if (length <= 0 || length > MAX_SHIFT_MINUTES) {
    ctx.addIssue({
      code: 'custom',
      path: ['endMin'],
      message: `A shift can be up to ${MAX_SHIFT_MINUTES / 60} hours long`,
    });
  } else if (value.breakMin >= length) {
    ctx.addIssue({
      code: 'custom',
      path: ['breakMin'],
      message: 'The break is longer than the shift',
    });
  }
};

const shiftFields = { ...times, employeeId: id.nullable(), note, accepted };
export const createShiftInput = z
  .object({ ...shiftFields, locationId: id })
  .superRefine(checkTimes);
export const updateShiftInput = z.object({ ...shiftFields, id }).superRefine(checkTimes);
export const moveShiftInput = z.object({ id, day, employeeId: id.nullable(), accepted });
export const candidatesInput = z
  .object({ ...times, locationId: id, shiftId: id.nullable() })
  .superRefine(checkTimes);

export const needInput = z
  .object({
    id: id.nullable(),
    locationId: id,
    role,
    weekdays: z.array(weekday).min(1, 'Pick at least one weekday').max(7),
    startMin,
    endMin,
    count: z.number().int().min(1).max(20),
  })
  .refine((v) => v.endMin > v.startMin && v.endMin - v.startMin <= DAY_MINUTES, {
    path: ['endMin'],
    message: 'The end has to be after the start',
  });
export const closureInput = z.object({
  locationId: id,
  day,
  reason: z.string().trim().min(2, 'Say why it is closed').max(80),
});

export const timeOffInput = z
  .object({ type: z.enum(TimeOffType), firstDay: day, lastDay: day, note })
  .refine((v) => v.lastDay >= v.firstDay, {
    path: ['lastDay'],
    message: 'The last day cannot be before the first',
  });
export const decideTimeOffInput = z.object({ id, approve: z.boolean(), note });

export const swapInput = z.object({
  shiftId: id,
  colleagueId: id,
  wantedShiftId: id.nullable(),
  note,
});
export const answerSwapInput = z.object({ id, agree: z.boolean(), note });
export const decideSwapInput = z.object({ id, approve: z.boolean(), note, accepted });

export const personWeekInput = z.object({ id, weekStart: monday });
export const updatePersonInput = z.object({
  id,
  homeLocationId: id,
  roles: z.array(role).max(4),
  contractMinutes: z.number().int().min(0).max(2880, 'At most 48 hours'),
  rateCents: z.number().int().min(1, 'Enter an hourly rate').max(100_000),
});
export const unavailabilityInput = z
  .object({
    employeeId: id,
    weekday,
    startMin,
    endMin: endMin.max(DAY_MINUTES),
    reason: z.string().trim().max(80),
  })
  .refine((v) => v.endMin > v.startMin, {
    path: ['endMin'],
    message: 'The end has to be after the start',
  });
export const overviewInput = z.object({ weekStart: monday });
