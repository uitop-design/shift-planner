'use client';

import { type ReactNode, useState } from 'react';
import { errorMessage } from '@/lib/errors';
import { inputClass } from '../form';
import { Button } from '../ui';

/** Yes and no with an optional answer. Used for managers and for the colleague of a swap. */
export function Decision({
  yes,
  no,
  pending,
  blocked = false,
  error,
  onDecide,
}: {
  yes: string;
  no: string;
  pending: boolean;
  /** Only a refusal is possible, e.g. because the plan has changed */
  blocked?: boolean;
  error: unknown;
  onDecide: (approve: boolean, note: string) => void;
}) {
  const [note, setNote] = useState('');
  return (
    <div className="mt-3">
      <div className="flex flex-wrap gap-2">
        <input
          aria-label="Answer"
          value={note}
          maxLength={300}
          placeholder="Answer, optional"
          onChange={(event) => setNote(event.target.value)}
          className={`${inputClass} min-w-40 flex-1`}
        />
        <Button disabled={pending} onClick={() => onDecide(false, note)}>
          {no}
        </Button>
        <Button look="primary" disabled={pending || blocked} onClick={() => onDecide(true, note)}>
          {yes}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="mt-2 rounded bg-red-50 px-3 py-2 text-sm text-red-800">
          {errorMessage(error)}
        </p>
      ) : null}
    </div>
  );
}

/** Quote of what somebody wrote along with a request or a decision. */
export function Remark({ children }: { children: ReactNode }) {
  return <p className="mt-1.5 border-l-2 border-stone-300 pl-2.5 text-stone-600">{children}</p>;
}
