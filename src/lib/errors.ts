import { TRPCClientError } from '@trpc/client';

/** Turns a tRPC error into one readable line, preferring the first field error. */
export function errorMessage(error: unknown): string {
  if (error instanceof TRPCClientError) {
    const data = error.data as { fieldErrors?: Record<string, string[] | undefined> } | undefined;
    const fields = data?.fieldErrors ? Object.entries(data.fieldErrors) : [];
    const [field, messages] = fields.find(([, list]) => list && list.length > 0) ?? [];
    if (field && messages?.[0]) return `${field}: ${messages[0]}`;
    return error.message;
  }
  return error instanceof Error ? error.message : 'Something went wrong';
}
