'use client';

import type { SwapStatus } from '@prisma/client';
import { useMutation } from '@tanstack/react-query';
import { formatInstant } from '@/lib/clock-time';
import { SWAP_STATUS_LABELS } from '@/lib/labels';
import { type RouterOutputs, useTRPC } from '@/lib/trpc';
import { useSaved } from '../form';
import { Button, Flag, IssueList } from '../ui';
import { Decision, Remark } from './decision';

export type Swap = RouterOutputs['swap']['list'][number];

export const SWAP_TONES: Record<SwapStatus, 'amber' | 'green' | 'red' | 'grey' | 'beet'> = {
  ASKED: 'grey',
  AGREED: 'amber',
  APPROVED: 'green',
  DECLINED: 'red',
  CANCELLED: 'grey',
};

export function SwapCard({ swap, zone }: { swap: Swap; zone: string }) {
  const trpc = useTRPC();
  const saved = useSaved();
  // A refusal means the plan moved on, so the warnings on the card are loaded again
  const answer = useMutation(trpc.swap.answer.mutationOptions({ onSuccess: saved }));
  const decide = useMutation(
    trpc.swap.decide.mutationOptions({ onSuccess: saved, onError: saved }),
  );
  const cancel = useMutation(trpc.swap.cancel.mutationOptions({ onSuccess: saved }));
  const issues = swap.checks.flatMap((check) => check.issues);
  const blocked = swap.late || issues.some((issue) => issue.blocking);

  return (
    <li className="px-4 py-3.5 text-sm">
      <div className="flex items-start justify-between gap-3">
        <p>
          <span className="font-semibold">{swap.requester.name}</span>{' '}
          {swap.wanted ? 'swaps with' : 'hands over to'}{' '}
          <span className="font-semibold">{swap.colleague.name}</span>
        </p>
        <Flag tone={SWAP_TONES[swap.status]}>{SWAP_STATUS_LABELS[swap.status]}</Flag>
      </div>
      <p className="mt-1">{swap.offered}</p>
      {swap.wanted && (
        <p>
          <span className="text-stone-600">for</span> {swap.wanted}
        </p>
      )}
      <p className="mt-1 text-xs text-stone-600">Asked {formatInstant(swap.createdAt, zone)}</p>
      {swap.note && <Remark>{swap.note}</Remark>}
      {swap.late && (
        <p className="mt-2 text-red-800">
          The shift has already started, this can only be declined.
        </p>
      )}
      {swap.checks.map(
        (check) =>
          check.issues.length > 0 && (
            <div key={check.name} className="mt-2.5">
              <p className="mb-1 text-xs text-stone-600">
                {check.name} would work {check.gets}
              </p>
              <IssueList issues={check.issues} />
            </div>
          ),
      )}
      {swap.canDecide && !swap.late && issues.length === 0 && (
        <p className="mt-2 text-emerald-800">✓ Fits the planning rules</p>
      )}
      {swap.canDecide && (
        <Decision
          yes={issues.length > 0 && !blocked ? 'Approve with warnings' : 'Approve'}
          no="Decline"
          pending={decide.isPending}
          blocked={blocked}
          error={decide.error}
          onDecide={(approve, note) =>
            decide.mutate({
              id: swap.id,
              approve,
              note,
              accepted: issues.filter((issue) => !issue.blocking).map((issue) => issue.code),
            })
          }
        />
      )}
      {swap.canAnswer && (
        <Decision
          yes="I can do it"
          no="No"
          pending={answer.isPending}
          blocked={swap.late}
          error={answer.error}
          onDecide={(agree, note) => answer.mutate({ id: swap.id, agree, note })}
        />
      )}
      {swap.canCancel && (
        <Button
          small
          className="mt-3"
          disabled={cancel.isPending}
          onClick={() => cancel.mutate({ id: swap.id })}
        >
          Withdraw
        </Button>
      )}
    </li>
  );
}
