import type { Prisma, SwapRequest } from '@prisma/client';
import type { z } from 'zod';
import { mondayOf, toDate, toDay } from '@/lib/days';
import { checkAssignment, type Issue } from '@/lib/rules';
import { describeShift, shiftWhen } from '@/lib/shift-text';
import type { answerSwapInput, decideSwapInput, swapInput } from '@/lib/validation';
import { changedAt, logChange } from './changes';
import {
  assertAccepted,
  cancelSwaps,
  type LoadedPerson,
  loadPeople,
  lockPeople,
  lockWeeks,
  toPlanned,
} from './planning';
import {
  conflict,
  type Db,
  forbidden,
  isManager,
  notFound,
  type Tx,
  type User,
  type UserContext,
  write,
} from './trpc';

const shiftInclude = {
  week: { include: { location: true } },
  employee: { select: { name: true } },
} satisfies Prisma.ShiftInclude;
type FullShift = Prisma.ShiftGetPayload<{ include: typeof shiftInclude }>;

const OPEN: Prisma.EnumSwapStatusFilter = { in: ['ASKED', 'AGREED'] };

function words(shift: FullShift): string {
  return describeShift({ ...shift, day: toDay(shift.day) }, shift.week.location.name);
}

/** The person's plan without the shift they give away, checked against the one they get. */
async function checkTaker(db: Db | Tx, takerId: string, gets: FullShift, gives: FullShift | null) {
  const weekStart = mondayOf(toDay(gets.day));
  const people = await loadPeople(db, weekStart, { id: takerId });
  const person = people.get(takerId);
  if (!person) notFound('Person');
  return { person, issues: issuesFor(person, gets, gives?.id) };
}

function issuesFor(person: LoadedPerson, gets: FullShift, givesId?: string): Issue[] {
  const rest = person.shifts.filter((shift) => shift.id !== givesId);
  return checkAssignment({ ...person, shifts: rest }, toPlanned(gets));
}

/** Own published shifts that have not started, and who could take them or swap. */
export async function swapOptions(ctx: UserContext, shiftId: string) {
  const { prisma: db, user, now } = ctx;
  const shift = await db.shift.findUnique({ where: { id: shiftId }, include: shiftInclude });
  if (!shift || shift.employeeId !== user.id) notFound('Shift');
  const weekStart = mondayOf(toDay(shift.day));
  const [people, theirShifts] = await Promise.all([
    loadPeople(db, weekStart),
    db.shift.findMany({
      where: {
        employeeId: { not: null },
        startsAt: { gt: now },
        week: { status: 'PUBLISHED', weekStart: toDate(weekStart) },
        offers: { none: { status: OPEN } },
        wanted: { none: { status: OPEN } },
      },
      orderBy: { startsAt: 'asc' },
      include: shiftInclude,
    }),
  ]);
  const me = people.get(user.id);
  if (!me) notFound('Person');
  const possible = (issues: Issue[]) => issues.every((issue) => !issue.blocking);
  return {
    shift: words(shift),
    colleagues: [...people.values()]
      .filter((person) => person.id !== user.id && person.roles.includes(shift.role))
      .map((person) => ({
        id: person.id,
        name: person.name,
        place: person.homeName,
        canTake: possible(issuesFor(person, shift)),
        swaps: theirShifts
          .filter((own) => own.employeeId === person.id)
          .filter(
            (own) =>
              possible(issuesFor(person, shift, own.id)) && possible(issuesFor(me, own, shift.id)),
          )
          .map((own) => ({ id: own.id, text: words(own) })),
      }))
      .filter((person) => person.canTake || person.swaps.length > 0),
  };
}

async function readShift(tx: Tx, id: string, ownerId: string, now: Date): Promise<FullShift> {
  const shift = await tx.shift.findUnique({ where: { id }, include: shiftInclude });
  if (!shift || shift.employeeId !== ownerId || shift.week.status !== 'PUBLISHED') {
    notFound('Shift');
  }
  if (shift.startsAt <= now) conflict('This shift has already started');
  return shift;
}

export function requestSwap(ctx: UserContext, input: z.output<typeof swapInput>) {
  const { user, now } = ctx;
  if (input.colleagueId === user.id) conflict('Pick a colleague');
  return write(ctx.prisma, async (tx) => {
    const ids = [input.shiftId, input.wantedShiftId].filter((id) => id !== null);
    const weeks = await tx.shift.findMany({
      where: { id: { in: ids } },
      select: { weekId: true },
    });
    await lockWeeks(
      tx,
      weeks.map((shift) => shift.weekId),
    );
    const shift = await readShift(tx, input.shiftId, user.id, now);
    const wanted = input.wantedShiftId
      ? await readShift(tx, input.wantedShiftId, input.colleagueId, now)
      : null;
    const taken = await tx.swapRequest.count({
      where: {
        status: OPEN,
        OR: [{ shiftId: { in: ids } }, { wantedShiftId: { in: ids } }],
      },
    });
    if (taken > 0) conflict('One of these shifts is already part of an open request');

    const taker = await checkTaker(tx, input.colleagueId, shift, wanted);
    if (taker.issues.some((issue) => issue.blocking)) {
      conflict(`${taker.person.name} cannot take this shift under the planning rules`);
    }
    if (wanted) {
      const mine = await checkTaker(tx, user.id, wanted, shift);
      if (mine.issues.some((issue) => issue.blocking)) {
        conflict('You cannot take that shift under the planning rules');
      }
    }
    const request = await tx.swapRequest.create({
      data: {
        requesterId: user.id,
        colleagueId: input.colleagueId,
        shiftId: shift.id,
        wantedShiftId: wanted?.id,
        offered: words(shift),
        wanted: wanted && words(wanted),
        note: input.note,
        createdAt: now,
      },
    });
    return { id: request.id };
  });
}

async function lockRequest(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "SwapRequest" WHERE "id" = ${id} FOR UPDATE`;
  const request = await tx.swapRequest.findUnique({
    where: { id },
    include: { requester: true, colleague: true },
  });
  if (!request) notFound('Request');
  return request;
}

/** The colleague agrees or declines. An agreed request still needs a manager. */
export function answerSwap(ctx: UserContext, input: z.output<typeof answerSwapInput>) {
  return write(ctx.prisma, async (tx) => {
    const request = await lockRequest(tx, input.id);
    if (request.colleagueId !== ctx.user.id) notFound('Request');
    if (request.status !== 'ASKED') conflict('This request is already answered');
    await tx.swapRequest.update({
      where: { id: request.id },
      data: input.agree
        ? { status: 'AGREED' }
        : { status: 'DECLINED', decidedAt: ctx.now, decisionNote: input.note },
    });
    return { id: request.id };
  });
}

export function cancelSwap(ctx: UserContext, id: string) {
  return write(ctx.prisma, async (tx) => {
    const request = await lockRequest(tx, id);
    if (request.requesterId !== ctx.user.id) notFound('Request');
    if (request.status !== 'ASKED' && request.status !== 'AGREED') {
      conflict('This request is already closed');
    }
    await tx.swapRequest.update({
      where: { id },
      data: { status: 'CANCELLED', decidedAt: ctx.now },
    });
    return { id };
  });
}

function isInvolved(request: SwapRequest, user: User): boolean {
  return request.requesterId === user.id || request.colleagueId === user.id;
}

/**
 * Approval moves the shifts. The rules are checked again for both people, since the plan may
 * have changed between asking and deciding.
 */
export async function decideSwap(ctx: UserContext, input: z.output<typeof decideSwapInput>) {
  const { user, now } = ctx;
  const peek = await ctx.prisma.swapRequest.findUnique({
    where: { id: input.id },
    include: { shift: true, wantedShift: true },
  });
  if (!peek) notFound('Request');
  return write(ctx.prisma, async (tx) => {
    // Same order as edits of a shift: the weeks first, then the request
    const weekIds = [peek.shift, peek.wantedShift].flatMap((s) => (s ? [s.weekId] : []));
    await lockWeeks(tx, weekIds);
    const request = await lockRequest(tx, input.id);
    if (request.status !== 'AGREED') conflict('This request is not waiting for a decision');
    if (isInvolved(request, user)) forbidden('Another manager has to decide your own request');
    const decision = { decidedById: user.id, decidedAt: now, decisionNote: input.note };
    if (!input.approve) {
      await tx.swapRequest.update({
        where: { id: request.id },
        data: { status: 'DECLINED', ...decision },
      });
      return { approved: false };
    }

    await lockPeople(tx, [request.requesterId, request.colleagueId]);
    if (!request.shiftId) conflict('The shift no longer exists');
    const shift = await readShift(tx, request.shiftId, request.requesterId, now);
    const wanted = request.wantedShiftId
      ? await readShift(tx, request.wantedShiftId, request.colleagueId, now)
      : null;
    const taker = await checkTaker(tx, request.colleagueId, shift, wanted);
    const giver = wanted ? await checkTaker(tx, request.requesterId, wanted, shift) : null;
    assertAccepted([...taker.issues, ...(giver?.issues ?? [])], input.accepted);

    // Free the first shift before the second changes hands, or the two could overlap for a moment
    await tx.shift.update({
      where: { id: shift.id },
      data: { employeeId: null, rateCents: null },
    });
    if (wanted && giver) {
      await tx.shift.update({
        where: { id: wanted.id },
        data: {
          employeeId: giver.person.id,
          rateCents: giver.person.rateCents,
          ...changedAt(wanted.week, ctx),
        },
      });
    }
    await tx.shift.update({
      where: { id: shift.id },
      data: {
        employeeId: taker.person.id,
        rateCents: taker.person.rateCents,
        ...changedAt(shift.week, ctx),
      },
    });
    await tx.swapRequest.update({
      where: { id: request.id },
      data: { status: 'APPROVED', ...decision },
    });
    const ids = [shift.id, ...(wanted ? [wanted.id] : [])];
    await cancelSwaps(tx, ids, 'The shift went to somebody else', now);

    const names = [request.requester.name, request.colleague.name];
    const summary = wanted
      ? `${names[0]} and ${names[1]} swapped shifts`
      : `${names[0]} handed a shift to ${names[1]}`;
    const detail = wanted ? `${words(shift)} for ${words(wanted)}` : words(shift);
    await logChange(tx, shift.week, ctx, 'HANDED_OVER', summary, detail);
    if (wanted && wanted.weekId !== shift.weekId) {
      await logChange(tx, wanted.week, ctx, 'HANDED_OVER', summary, detail);
    }
    return { approved: true };
  });
}

export async function listSwaps(ctx: UserContext) {
  const { prisma: db, user, now } = ctx;
  const manager = isManager(user);
  const requests = await db.swapRequest.findMany({
    where: manager ? {} : { OR: [{ requesterId: user.id }, { colleagueId: user.id }] },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    include: {
      requester: { select: { id: true, name: true } },
      colleague: { select: { id: true, name: true } },
      decidedBy: { select: { name: true } },
      shift: { include: shiftInclude },
      wantedShift: { include: shiftInclude },
    },
  });
  return Promise.all(
    requests.map(async (request) => {
      const { shift, wantedShift } = request;
      const canDecide = manager && request.status === 'AGREED' && !isInvolved(request, user);
      const checks: { name: string; gets: string; issues: Issue[] }[] = [];
      if (canDecide && shift) {
        const taker = await checkTaker(db, request.colleagueId, shift, wantedShift);
        checks.push({ name: taker.person.name, gets: when(shift), issues: taker.issues });
        if (wantedShift) {
          const giver = await checkTaker(db, request.requesterId, wantedShift, shift);
          checks.push({ name: giver.person.name, gets: when(wantedShift), issues: giver.issues });
        }
      }
      const undecided = request.status === 'ASKED' || request.status === 'AGREED';
      return {
        id: request.id,
        requester: request.requester,
        colleague: request.colleague,
        offered: request.offered,
        wanted: request.wanted,
        note: request.note,
        status: request.status,
        createdAt: request.createdAt,
        decidedAt: request.decidedAt,
        decidedBy: request.decidedBy?.name ?? null,
        decisionNote: request.decisionNote,
        /** Undecided, but one of the shifts already began */
        late: undecided && [shift, wantedShift].some((s) => s !== null && s.startsAt <= now),
        checks,
        canAnswer: request.status === 'ASKED' && request.colleagueId === user.id,
        canDecide,
        canCancel: undecided && request.requesterId === user.id,
      };
    }),
  );
}

function when(shift: FullShift): string {
  return shiftWhen({ ...shift, day: toDay(shift.day) });
}
