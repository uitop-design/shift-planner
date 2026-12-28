'use client';

import { useMutation } from '@tanstack/react-query';
import { addDays, type Day, formatDayRange } from '@/lib/days';
import { errorIssues } from '@/lib/errors';
import { pluralize } from '@/lib/labels';
import { useTRPC } from '@/lib/trpc';
import { FormDialog, useSaved } from '../form';
import { IssueList } from '../ui';
import type { Week } from './shift-card';

const FACTS = 'space-y-1.5 text-sm sm:col-span-2';

export function PublishDialog({ week, onClose }: { week: Week; onClose: () => void }) {
  const trpc = useTRPC();
  const publish = useMutation(
    trpc.schedule.publish.mutationOptions({ onSuccess: useSaved(onClose) }),
  );
  const open = week.shifts.filter((shift) => !shift.employeeId).length;
  const warnings = week.shifts.filter((shift) => shift.issues.length > 0).length;
  const gaps = (week.coverage ?? []).flatMap((role) => role.days).flatMap((day) => day.gaps);
  return (
    <FormDialog
      title={`Publish ${week.location.name}, ${formatDayRange(week.weekStart, addDays(week.weekStart, 6))}`}
      submitLabel="Publish week"
      pending={publish.isPending}
      error={publish.error}
      onSubmit={() => publish.mutate({ locationId: week.location.id, weekStart: week.weekStart })}
      onClose={onClose}
    >
      <div className={FACTS}>
        <p>
          Staff will see {pluralize(week.shifts.length, 'shift')}. Later changes stay possible and
          are listed below the schedule.
        </p>
        {(open > 0 || gaps.length > 0 || warnings > 0) && (
          <ul className="list-disc rounded bg-amber-50 py-2 pr-3 pl-8 text-amber-950">
            {open > 0 && <li>{pluralize(open, 'shift')} without a person</li>}
            {gaps.length > 0 && <li>{pluralize(gaps.length, 'gap')} in coverage</li>}
            {warnings > 0 && <li>{pluralize(warnings, 'shift')} with warnings</li>}
          </ul>
        )}
      </div>
    </FormDialog>
  );
}

export function CopyDialog({ week, onClose }: { week: Week; onClose: () => void }) {
  const trpc = useTRPC();
  const copy = useMutation(trpc.schedule.copyPrevious.mutationOptions({ onSuccess: useSaved() }));
  const from = addDays(week.weekStart, -7);
  const existing = week.shifts.length;

  if (copy.data) {
    const { copied, skipped, leftOpen } = copy.data;
    return (
      <FormDialog title={`${pluralize(copied, 'shift')} copied`} onClose={onClose}>
        <div className={FACTS}>
          {skipped > 0 && (
            <p>{pluralize(skipped, 'shift')} skipped, the location is closed on that day.</p>
          )}
          {leftOpen.length === 0 ? (
            <p>Everybody can work the same shifts again.</p>
          ) : (
            <>
              <p>{pluralize(leftOpen.length, 'shift')} left open:</p>
              <ul className="max-h-72 divide-y divide-stone-200 overflow-y-auto rounded border border-stone-300">
                {leftOpen.map((entry) => (
                  <li key={entry.shift + entry.person} className="px-3 py-2">
                    <span className="font-medium">{entry.shift}</span>
                    <span className="block text-xs text-stone-600">
                      {entry.person}: {entry.reason}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </FormDialog>
    );
  }

  return (
    <FormDialog
      title="Copy the previous week"
      submitLabel={existing > 0 ? 'Replace and copy' : 'Copy shifts'}
      pending={copy.isPending}
      error={copy.error}
      onSubmit={() =>
        copy.mutate({
          locationId: week.location.id,
          weekStart: week.weekStart,
          replace: existing > 0,
        })
      }
      onClose={onClose}
    >
      <div className={FACTS}>
        <p>
          Takes {pluralize(week.previousShifts, 'shift')} from{' '}
          {formatDayRange(from, addDays(from, 6))} with the same people and hours. Anyone who cannot
          work this time leaves the shift open. Notes are not copied.
        </p>
        {existing > 0 && (
          <p className="rounded bg-amber-50 px-3 py-2 text-amber-950">
            The {pluralize(existing, 'shift')} already in this draft will be deleted.
          </p>
        )}
      </div>
    </FormDialog>
  );
}

export type Move = { shiftId: string; day: Day; employeeId: string | null; name: string };

/** Shown when a dropped shift breaks a rule. Warnings can be accepted right here. */
export function MoveDialog({
  move,
  error,
  pending,
  onAccept,
  onClose,
}: {
  move: Move;
  error: unknown;
  pending: boolean;
  onAccept: (codes: string[]) => void;
  onClose: () => void;
}) {
  const issues = errorIssues(error);
  const possible = issues.length > 0 && issues.every((issue) => !issue.blocking);
  return (
    <FormDialog
      title={possible ? `Move to ${move.name}?` : `Cannot move to ${move.name}`}
      submitLabel={possible ? 'Move anyway' : undefined}
      pending={pending}
      error={issues.length === 0 ? error : undefined}
      onSubmit={() => onAccept(issues.map((issue) => issue.code))}
      onClose={onClose}
    >
      <div className="sm:col-span-2">
        <IssueList issues={issues} />
      </div>
    </FormDialog>
  );
}
