import type { z } from 'zod';
import { addDays, type Day, mondayOf, toDate, toDay } from '@/lib/days';
import { ROLE_LABELS } from '@/lib/labels';
import { checkAssignment, paidMinutes, weekMinutes } from '@/lib/rules';
import type { unavailabilityInput, updatePersonInput } from '@/lib/validation';
import { getLocation, loadPeople, lockPeople, toPlanned } from './planning';
import { conflict, type Db, isManager, notFound, type UserContext, write } from './trpc';

/** Weeks shown on a personal schedule. */
const WEEKS_SHOWN = 4;

export async function listPeople(db: Db, today: Day) {
  const weekStart = mondayOf(today);
  const [people, details] = await Promise.all([
    loadPeople(db, weekStart),
    db.employee.findMany({
      include: {
        timeOff: {
          where: { status: 'APPROVED', lastDay: { gte: toDate(today) } },
          orderBy: { firstDay: 'asc' },
          take: 1,
        },
      },
    }),
  ]);
  const extra = new Map(details.map((person) => [person.id, person]));
  return [...people.values()].map((person) => {
    const off = extra.get(person.id)?.timeOff[0];
    return {
      id: person.id,
      name: person.name,
      isManager: extra.get(person.id)?.access === 'MANAGER',
      place: person.homeName,
      homeLocationId: person.homeLocationId,
      roles: person.roles,
      contractMin: person.contractMinutes,
      plannedMin: weekMinutes(person.shifts, weekStart),
      rateCents: person.rateCents,
      nextOff: off ? { firstDay: toDay(off.firstDay), lastDay: toDay(off.lastDay) } : null,
    };
  });
}

/** Personal schedule for four weeks. People see their own published shifts, managers all. */
export async function getPerson(ctx: UserContext, id: string, weekStart: Day) {
  const { prisma: db, user, now } = ctx;
  const manager = isManager(user);
  if (!manager && user.id !== id) notFound('Person');
  const lastDay = addDays(weekStart, WEEKS_SHOWN * 7 - 1);
  const range = { gte: toDate(weekStart), lte: toDate(lastDay) };
  const person = await db.employee.findUnique({
    where: { id },
    include: {
      home: true,
      unavailability: { orderBy: [{ weekday: 'asc' }, { startMin: 'asc' }] },
      timeOff: {
        where: {
          status: { in: ['PENDING', 'APPROVED'] },
          firstDay: { lte: range.lte },
          lastDay: { gte: range.gte },
        },
      },
      shifts: {
        where: { day: range, ...(manager ? {} : { week: { status: 'PUBLISHED' } }) },
        orderBy: { startsAt: 'asc' },
        include: {
          week: { include: { location: true } },
          offers: { where: { status: { in: ['ASKED', 'AGREED'] } }, select: { id: true } },
          wanted: { where: { status: { in: ['ASKED', 'AGREED'] } }, select: { id: true } },
        },
      },
    },
  });
  if (!person) notFound('Person');

  const starts = Array.from({ length: WEEKS_SHOWN }, (_, i) => addDays(weekStart, i * 7));
  const plans = manager
    ? await Promise.all(starts.map((start) => loadPeople(db, start, { id })))
    : [];

  return {
    id: person.id,
    name: person.name,
    isMe: person.id === user.id,
    isManager: person.access === 'MANAGER',
    canEdit: manager,
    home: { id: person.home.id, name: person.home.name },
    roles: person.roles,
    contractMin: person.contractMinutes,
    rateCents: person.rateCents,
    unavailability: person.unavailability,
    timeOff: person.timeOff.map((off) => ({
      id: off.id,
      type: off.type,
      firstDay: toDay(off.firstDay),
      lastDay: toDay(off.lastDay),
      status: off.status,
    })),
    weeks: starts.map((start, index) => {
      const planned = plans[index]?.get(id);
      const shifts = person.shifts.filter((shift) => mondayOf(toDay(shift.day)) === start);
      return {
        weekStart: start,
        totalMin: shifts.reduce((sum, shift) => sum + paidMinutes(shift), 0),
        shifts: shifts.map((shift) => {
          const inRequest = shift.offers.length + shift.wanted.length > 0;
          const published = shift.week.status === 'PUBLISHED';
          return {
            id: shift.id,
            day: toDay(shift.day),
            startMin: shift.startMin,
            endMin: shift.endMin,
            role: shift.role,
            place: shift.week.location.name,
            note: shift.note,
            draft: !published,
            inRequest,
            canSwap: person.id === user.id && published && !inRequest && shift.startsAt > now,
            issues: planned
              ? checkAssignment(planned, toPlanned(shift)).filter(
                  (issue) => issue.code !== 'OVER_CONTRACT',
                )
              : [],
          };
        }),
      };
    }),
  };
}

/**
 * A new rate counts from today on, past shifts keep what was paid. A role can only be taken away
 * when no upcoming shift needs it.
 */
export function updatePerson(ctx: UserContext, input: z.output<typeof updatePersonInput>) {
  const from = toDate(ctx.today);
  return write(ctx.prisma, async (tx) => {
    await lockPeople(tx, [input.id]);
    const person = await tx.employee.findUnique({ where: { id: input.id } });
    if (!person) notFound('Person');
    await getLocation(tx, input.homeLocationId);
    const roles = [...new Set(input.roles)];
    const blocked = await tx.shift.findFirst({
      where: { employeeId: person.id, day: { gte: from }, role: { notIn: roles } },
      orderBy: { day: 'asc' },
    });
    if (blocked) {
      const role = ROLE_LABELS[blocked.role].toLowerCase();
      conflict(`${person.name} still has upcoming shifts as ${role}`);
    }
    await tx.employee.update({
      where: { id: person.id },
      data: {
        homeLocationId: input.homeLocationId,
        roles,
        contractMinutes: input.contractMinutes,
        rateCents: input.rateCents,
      },
    });
    if (person.rateCents !== input.rateCents) {
      await tx.shift.updateMany({
        where: { employeeId: person.id, day: { gte: from } },
        data: { rateCents: input.rateCents },
      });
    }
    return { id: person.id };
  });
}

export async function addUnavailability(
  ctx: UserContext,
  input: z.output<typeof unavailabilityInput>,
) {
  if (!isManager(ctx.user) && ctx.user.id !== input.employeeId) notFound('Person');
  return write(ctx.prisma, async (tx) => {
    await lockPeople(tx, [input.employeeId]);
    const { employeeId, weekday, startMin, endMin } = input;
    if (!(await tx.employee.findUnique({ where: { id: employeeId } }))) notFound('Person');
    const same = await tx.unavailability.count({
      where: { employeeId, weekday, startMin: { lt: endMin }, endMin: { gt: startMin } },
    });
    if (same > 0) conflict('These hours overlap with an existing entry');
    const entry = await tx.unavailability.create({ data: input });
    return { id: entry.id };
  });
}

export async function removeUnavailability(ctx: UserContext, id: string) {
  const { count } = await ctx.prisma.unavailability.deleteMany({
    where: { id, ...(isManager(ctx.user) ? {} : { employeeId: ctx.user.id }) },
  });
  if (count === 0) notFound('Entry');
  return { id };
}
