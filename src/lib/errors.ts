import { TRPCClientError } from '@trpc/client';
import type { Issue } from './rules';

type ErrorData = { fieldErrors?: Record<string, string[] | undefined>; issues?: Issue[] };

/** Turns a tRPC error into one readable line, preferring the first field error. */
export function errorMessage(error: unknown): string {
  if (error instanceof TRPCClientError) {
    const fields = Object.values((error.data as ErrorData | undefined)?.fieldErrors ?? {});
    return fields.find((list) => list && list.length > 0)?.[0] ?? error.message;
  }
  return error instanceof Error ? error.message : 'Something went wrong';
}

/** Broken planning rules sent along with a conflict, empty for every other error. */
export function errorIssues(error: unknown): Issue[] {
  if (!(error instanceof TRPCClientError)) return [];
  return (error.data as ErrorData | undefined)?.issues ?? [];
}
