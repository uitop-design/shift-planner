import type { Employee, TimeOff } from '@prisma/client';
import type { z } from 'zod';
import { toInstant } from '@/lib/clock-time';
import { addDays, type Day, formatDayRange, toDate, toDay } from '@/lib/days';
import { describeShift } from '@/lib/shift-text';
import type { decideTimeOffInput, timeOffInput } from '@/lib/validation';
import { type Actor, changedAt, logChange } from './changes';
import { cancelSwaps, lockPeople, lockWeeks } from './planning';
import {
  badRequest,
  conflict,
  type Db,
  forbidden,
  isManager,
  notFound,
  type Tx,
  type UserContext,
  write,
} from './trpc';

type Request = TimeOff & { employee: Employee & { home: { timeZone: string } } };

/** Shifts that have not ended yet and touch the days off, counted in the home time zone. */
function affectedShifts(db: Db | Tx, off: Request, now: Date) {
  const from = toInstant(toDay(off.firstDay), 0, off.employee.home.timeZone);
  const to = toInstant(addDays(toDay(off.lastDay), 1), 0, off.employee.home.timeZone);
  return db.shift.findMany({
    where: {
      employeeId: off.employeeId,
      startsAt: { lt: to },
      endsAt: { gt: from > now ? from : now },
    },
    orderBy: { startsAt: 'asc' },
    include: { week: { include: { location: true } } },
  });
}

export async function listTimeOff(ctx: UserContext) {
  const { prisma: db, user, now, today } = ctx;
  const manager = isManager(user);
  const requests = await db.timeOff.findMany({
    where: manager ? {} : { employeeId: user.id },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    include: { employee: { include: { home: true } }, decidedBy: { select: { name: true } } },
  });
  return Promise.all(
    requests.map(async (off) => {
      const pending = off.status === 'PENDING';
      const mine = off.employeeId === user.id;
      const affected = pending && manager ? await affectedShifts(db, off, now) : [];
      return {
        id: off.id,
        person: { id: off.employee.id, name: off.employee.name, place: off.employee.home.name },
        type: off.type,
        firstDay: toDay(off.firstDay),
        lastDay: toDay(off.lastDay),
        note: off.note,
        status: off.status,
        createdAt: off.createdAt,
        decidedAt: off.decidedAt,
        decidedBy: off.decidedBy?.name ?? null,
        decisionNote: off.decisionNote,
        shifts: affected.map((shift) =>
          describeShift({ ...shift, day: toDay(shift.day) }, shift.week.location.name),
        ),
        canDecide: pending && manager && !mine,
        canCancel: isCancellable(off, today) && (mine || manager),
      };
    }),
  );
}

function isCancellable(off: TimeOff, today: Day): boolean {
  return off.status === 'PENDING' || (off.status === 'APPROVED' && toDay(off.lastDay) >= today);
}

export function requestTimeOff(ctx: UserContext, input: z.output<typeof timeOffInput>) {
  if (input.firstDay < ctx.today) badRequest('Time off cannot start in the past');
  return write(ctx.prisma, async (tx) => {
    const off = await tx.timeOff.create({
      data: {
        employeeId: ctx.user.id,
        type: input.type,
        firstDay: toDate(input.firstDay),
        lastDay: toDate(input.lastDay),
        note: input.note,
        createdAt: ctx.now,
      },
    });
    return { id: off.id };
  });
}

async function lockRequest(tx: Tx, id: string): Promise<Request> {
  await tx.$queryRaw`SELECT "id" FROM "TimeOff" WHERE "id" = ${id} FOR UPDATE`;
  const off = await tx.timeOff.findUnique({
    where: { id },
    include: { employee: { include: { home: true } } },
  });
  if (!off) notFound('Request');
  return off;
}

/** Approving opens the shifts on these days, so nobody is ever planned during time off. */
export function decideTimeOff(ctx: UserContext, input: z.output<typeof decideTimeOffInput>) {
  const actor: Actor = ctx;
  return write(ctx.prisma, async (tx) => {
    const off = await lockRequest(tx, input.id);
    if (off.status !== 'PENDING') conflict('This request is already closed');
    if (off.employeeId === ctx.user.id) forbidden('Another manager has to decide your own request');

    let freed = 0;
    if (input.approve) {
      const before = await affectedShifts(tx, off, ctx.now);
      const weeks = new Set(before.map((shift) => shift.weekId));
      await lockWeeks(tx, [...weeks]);
      await lockPeople(tx, [off.employeeId]);
      // Read again under the locks, a shift may have been planned in the meantime
      const shifts = await affectedShifts(tx, off, ctx.now);
      if (shifts.some((shift) => !weeks.has(shift.weekId))) {
        conflict('The schedule just changed, please try again');
      }
      for (const shift of shifts) {
        await tx.shift.update({
          where: { id: shift.id },
          data: { employeeId: null, rateCents: null, ...changedAt(shift.week, actor) },
        });
        await logChange(
          tx,
          shift.week,
          actor,
          'OPENED',
          `Opened ${describeShift({ ...shift, day: toDay(shift.day) }, shift.week.location.name)}`,
          `${off.employee.name} is off, ${formatDayRange(toDay(off.firstDay), toDay(off.lastDay))}`,
        );
      }
      await cancelSwaps(
        tx,
        shifts.map((shift) => shift.id),
        `${off.employee.name} has time off`,
        ctx.now,
      );
      freed = shifts.length;
    }
    await tx.timeOff.update({
      where: { id: off.id },
      data: {
        status: input.approve ? 'APPROVED' : 'DECLINED',
        decidedById: ctx.user.id,
        decidedAt: ctx.now,
        decisionNote: input.note,
      },
    });
    return { freed };
  });
}

/** Shifts that were opened by an approval stay open, the manager plans them again. */
export function cancelTimeOff(ctx: UserContext, id: string) {
  return write(ctx.prisma, async (tx) => {
    const off = await lockRequest(tx, id);
    if (off.employeeId !== ctx.user.id && !isManager(ctx.user)) notFound('Request');
    if (!isCancellable(off, ctx.today)) conflict('This request can no longer be cancelled');
    await tx.timeOff.update({
      where: { id },
      data: { status: 'CANCELLED', decidedById: ctx.user.id, decidedAt: ctx.now },
    });
    return { id };
  });
}
