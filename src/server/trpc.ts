import { Prisma, type PrismaClient } from '@prisma/client';
import { initTRPC, TRPCError } from '@trpc/server';
import superjson from 'superjson';
import { ZodError, z } from 'zod';
import { prisma } from '@/lib/prisma';
import type { Issue } from '@/lib/rules';
import { now, today } from './clock';
import { findUser } from './session';

export type Db = PrismaClient;
export type Tx = Prisma.TransactionClient;

export async function createContext(cookieHeader: string | null) {
  return { prisma, now: now(), today: today(), user: await findUser(prisma, cookieHeader) };
}
export type Context = Awaited<ReturnType<typeof createContext>>;
export type User = NonNullable<Context['user']>;
/** Context of a procedure that has a known user. */
export type UserContext = Omit<Context, 'user'> & { user: User };

/** Carries the broken rules to the client, which lists them and may accept the warnings. */
class RuleViolation extends Error {
  constructor(readonly issues: Issue[]) {
    super('Planning rules');
  }
}

const t = initTRPC.context<Context>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    return {
      ...shape,
      data: {
        ...shape.data,
        fieldErrors:
          error.cause instanceof ZodError ? z.flattenError(error.cause).fieldErrors : undefined,
        issues: error.cause instanceof RuleViolation ? error.cause.issues : undefined,
      },
    };
  },
});

export const router = t.router;

export const staffProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.user) {
    throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Nobody is set up yet, run the seed' });
  }
  return next({ ctx: { ...ctx, user: ctx.user } });
});

export const managerProcedure = staffProcedure.use(({ ctx, next }) => {
  if (!isManager(ctx.user)) forbidden('Only managers can do this');
  return next();
});

export function isManager(user: User): boolean {
  return user.access === 'MANAGER';
}

export function notFound(what: string): never {
  throw new TRPCError({ code: 'NOT_FOUND', message: `${what} not found` });
}

export function forbidden(message: string): never {
  throw new TRPCError({ code: 'FORBIDDEN', message });
}

export function conflict(message: string): never {
  throw new TRPCError({ code: 'CONFLICT', message });
}

export function badRequest(message: string): never {
  throw new TRPCError({ code: 'BAD_REQUEST', message });
}

export function rulesBroken(message: string, issues: Issue[]): never {
  throw new TRPCError({ code: 'CONFLICT', message, cause: new RuleViolation(issues) });
}

const CONSTRAINTS: [name: string, message: string][] = [
  ['Shift_no_overlap', 'This person already has a shift at that time'],
  ['TimeOff_no_overlap', 'There is already a request for some of these days'],
  ['SwapRequest_one_open_per_shift', 'This shift is already part of an open request'],
];

/**
 * Transaction for a change. The services check their rules under row locks; if a database
 * constraint still refuses the change, its name is turned into a readable conflict.
 */
export async function write<T>(db: Db, work: (tx: Tx) => Promise<T>): Promise<T> {
  try {
    return await db.$transaction(work, { timeout: 20_000 });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError ||
      error instanceof Prisma.PrismaClientUnknownRequestError
    ) {
      const target = 'meta' in error ? JSON.stringify(error.meta ?? {}) : '';
      const hit = CONSTRAINTS.find(
        ([name]) => error.message.includes(name) || target.includes(name),
      );
      if (hit) conflict(hit[1]);
    }
    throw error;
  }
}
