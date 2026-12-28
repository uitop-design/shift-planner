'use client';

import { createContext, type ReactNode, useContext } from 'react';
import type { Day } from '@/lib/days';
import type { Session } from '@/server/session';

type Value = Omit<Session, 'user'> & { user: NonNullable<Session['user']>; today: Day };

const SessionContext = createContext<Value | null>(null);

/** Passes the picked person and the server's day down, so forms and rights agree with the API. */
export function SessionProvider({ value, children }: { value: Value; children: ReactNode }) {
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Value {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside a SessionProvider');
  return value;
}
