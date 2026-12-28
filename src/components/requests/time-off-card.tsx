'use client';

import type { TimeOffStatus } from '@prisma/client';
import { useMutation } from '@tanstack/react-query';
import { formatInstant } from '@/lib/clock-time';
import { daysBetween, formatDayRange } from '@/lib/days';
import { pluralize, TIME_OFF_LABELS, TIME_OFF_STATUS_LABELS } from '@/lib/labels';
import { type RouterOutputs, useTRPC } from '@/lib/trpc';
import { useSaved } from '../form';
import { useSession } from '../session-context';
import { Button, Flag } from '../ui';
import { Decision, Remark } from './decision';

export type TimeOffRequest = RouterOutputs['timeOff']['list'][number];

export const TIME_OFF_TONES: Record<TimeOffStatus, 'amber' | 'green' | 'red' | 'grey'> = {
  PENDING: 'amber',
  APPROVED: 'green',
  DECLINED: 'red',
  CANCELLED: 'grey',
};

export function TimeOffCard({ request, zone }: { request: TimeOffRequest; zone: string }) {
  const trpc = useTRPC();
  const { user } = useSession();
  const saved = useSaved();
  const decide = useMutation(trpc.timeOff.decide.mutationOptions({ onSuccess: saved }));
  const cancel = useMutation(trpc.timeOff.cancel.mutationOptions({ onSuccess: saved }));
  const mine = request.person.id === user.id;
  const days = daysBetween(request.firstDay, request.lastDay) + 1;

  return (
    <li className="px-4 py-3.5 text-sm">
      <div className="flex items-start justify-between gap-3">
        <p>
          <span className="font-semibold">{request.person.name}</span>{' '}
          <span className="text-stone-600">{request.person.place}</span>
        </p>
        <Flag tone={TIME_OFF_TONES[request.status]}>{TIME_OFF_STATUS_LABELS[request.status]}</Flag>
      </div>
      <p className="mt-1">
        {TIME_OFF_LABELS[request.type]}, {formatDayRange(request.firstDay, request.lastDay)}{' '}
        <span className="text-stone-600">({pluralize(days, 'day')})</span>
      </p>
      <p className="mt-1 text-xs text-stone-600">Asked {formatInstant(request.createdAt, zone)}</p>
      {request.note && <Remark>{request.note}</Remark>}
      {request.canDecide &&
        (request.shifts.length > 0 ? (
          <div className="mt-2.5 rounded bg-amber-50 px-2.5 py-2 text-amber-950">
            Approving opens {pluralize(request.shifts.length, 'planned shift')}:
            <ul className="mt-1 list-disc pl-5">
              {request.shifts.map((shift) => (
                <li key={shift}>{shift}</li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="mt-2 text-emerald-800">✓ No shifts planned on these days</p>
        ))}
      {request.canDecide && (
        <Decision
          yes="Approve"
          no="Decline"
          pending={decide.isPending}
          error={decide.error}
          onDecide={(approve, note) => decide.mutate({ id: request.id, approve, note })}
        />
      )}
      {request.status === 'PENDING' && mine && user.isManager && (
        <p className="mt-2 text-stone-600">Another manager has to decide this one.</p>
      )}
      {request.canCancel && mine && (
        <Button
          small
          className="mt-3"
          disabled={cancel.isPending}
          onClick={() => cancel.mutate({ id: request.id })}
        >
          {request.status === 'PENDING' ? 'Withdraw' : 'Cancel this time off'}
        </Button>
      )}
    </li>
  );
}
