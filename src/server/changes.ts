import type { ChangeType, ScheduleWeek } from '@prisma/client';
import type { Tx, User } from './trpc';

export type Actor = { user: User; now: Date };

/**
 * Writes to the log of a published week, in the transaction of the change itself. Drafts are
 * free to change without a trace.
 */
export async function logChange(
  tx: Tx,
  week: ScheduleWeek,
  actor: Actor,
  type: ChangeType,
  summary: string,
  detail = '',
) {
  if (week.status !== 'PUBLISHED') return;
  await tx.scheduleChange.create({
    data: { weekId: week.id, type, summary, detail, actorId: actor.user.id, createdAt: actor.now },
  });
}

/** Marks a shift as different from what was published. */
export function changedAt(week: ScheduleWeek, actor: Actor): { changedAt?: Date } {
  return week.status === 'PUBLISHED' ? { changedAt: actor.now } : {};
}
