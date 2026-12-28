import { Prisma } from '@prisma/client';
import type { z } from 'zod';
import { type Day, toDate, toDay } from '@/lib/days';
import type { closureInput, needInput } from '@/lib/validation';
import { getLocation } from './planning';
import { conflict, type Db, notFound } from './trpc';

export async function getStaffing(db: Db, locationId: string, today: Day) {
  const [location, needs, closures] = await Promise.all([
    getLocation(db, locationId),
    db.staffingNeed.findMany({
      where: { locationId },
      orderBy: [{ weekday: 'asc' }, { startMin: 'asc' }, { endMin: 'asc' }],
    }),
    db.closure.findMany({
      where: { locationId, day: { gte: toDate(today) } },
      orderBy: { day: 'asc' },
    }),
  ]);
  return {
    location,
    needs,
    closures: closures.map(({ id, day, reason }) => ({ id, day: toDay(day), reason })),
  };
}

/** Turns the unique index on role, weekday and window into a readable message. */
async function unique<T>(message: string, work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') conflict(message);
      if (error.code === 'P2025') notFound('Entry');
    }
    throw error;
  }
}

/** Creates one entry per picked weekday, or changes a single existing one. */
export async function saveNeed(db: Db, input: z.output<typeof needInput>) {
  const { id, weekdays, locationId, ...fields } = input;
  const message = 'The same role and hours are already listed for one of these days';
  if (id) {
    const [weekday, ...more] = weekdays;
    if (!weekday || more.length > 0) conflict('An entry belongs to one weekday');
    await unique(
      message,
      db.staffingNeed.update({ where: { id, locationId }, data: { ...fields, weekday } }),
    );
    return { saved: 1 };
  }
  await getLocation(db, locationId);
  const { count } = await unique(
    message,
    db.staffingNeed.createMany({
      data: [...new Set(weekdays)].map((weekday) => ({ ...fields, weekday, locationId })),
    }),
  );
  return { saved: count };
}

export async function removeNeed(db: Db, id: string) {
  const { count } = await db.staffingNeed.deleteMany({ where: { id } });
  if (count === 0) notFound('Entry');
  return { id };
}

export async function addClosure(db: Db, input: z.output<typeof closureInput>, today: Day) {
  if (input.day < today) conflict('This day is already over');
  await getLocation(db, input.locationId);
  const closure = await unique(
    'This day is already marked as closed',
    db.closure.create({ data: { ...input, day: toDate(input.day) } }),
  );
  return { id: closure.id };
}

export async function removeClosure(db: Db, id: string) {
  const { count } = await db.closure.deleteMany({ where: { id } });
  if (count === 0) notFound('Closed day');
  return { id };
}
