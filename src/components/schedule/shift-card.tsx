'use client';

import { formatRange } from '@/lib/clock-time';
import { ROLE_LABELS } from '@/lib/labels';
import type { RouterOutputs } from '@/lib/trpc';
import { ROLE_COLORS } from '../ui';

export type Week = RouterOutputs['schedule']['week'];
export type WeekShift = Week['shifts'][number];

/** One shift in the grid. Draggable and clickable for managers, plain text for everyone else. */
export function ShiftCard({
  shift,
  editable,
  moving,
  onOpen,
  onDragStart,
  onDragEnd,
}: {
  shift: WeekShift;
  editable: boolean;
  moving: boolean;
  onOpen: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  const blocked = shift.issues.some((issue) => issue.blocking);
  const details = [
    ...shift.issues.map((issue) => issue.message),
    shift.note,
    shift.changed && 'Changed after publishing',
    shift.inRequest && 'Part of an open swap request',
  ].filter(Boolean);
  const body = (
    <>
      <span className={`w-1 shrink-0 rounded-l ${ROLE_COLORS[shift.role].bg}`} />
      <span className="min-w-0 flex-1 px-1.5 py-1">
        <span className="flex items-center justify-between gap-1">
          <span className="text-[13px] font-semibold tabular-nums">
            {formatRange(shift.startMin, shift.endMin)}
          </span>
          <span className="flex items-center gap-0.5">
            {shift.inRequest && (
              <span className="text-xs text-stone-600" aria-hidden="true">
                ⇄
              </span>
            )}
            {shift.issues.length > 0 && (
              <span
                aria-hidden="true"
                className={`flex h-4 w-4 items-center justify-center rounded-full text-[11px] font-bold ${
                  blocked ? 'bg-red-600 text-white' : 'bg-amber-300 text-amber-950'
                }`}
              >
                !
              </span>
            )}
          </span>
        </span>
        <span className="flex items-center gap-1 text-xs text-stone-600">
          {ROLE_LABELS[shift.role]}
          {shift.changed && (
            <span className="ml-auto h-1.5 w-1.5 rounded-full bg-beet" aria-hidden="true" />
          )}
        </span>
      </span>
    </>
  );
  const look = `flex w-full rounded border text-left ${
    shift.employeeId ? 'border-stone-300 bg-white' : 'border-dashed border-beet bg-beet-soft'
  } ${moving ? 'opacity-40' : ''}`;
  if (!editable) {
    return (
      <div className={look} title={details.join('\n') || undefined}>
        {body}
      </div>
    );
  }
  return (
    <button
      type="button"
      draggable
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', shift.id);
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      title={details.join('\n') || undefined}
      aria-label={[
        `${formatRange(shift.startMin, shift.endMin)} ${ROLE_LABELS[shift.role]}`,
        ...details,
      ].join('. ')}
      className={`${look} cursor-grab hover:border-crust hover:shadow-sm focus-visible:outline-2 focus-visible:outline-beet`}
    >
      {body}
    </button>
  );
}
