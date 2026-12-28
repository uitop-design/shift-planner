'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { formatHours, formatInstant } from '@/lib/clock-time';
import { pluralize } from '@/lib/labels';
import { formatEuros } from '@/lib/money';
import { useTRPC } from '@/lib/trpc';
import { useSaved } from '../form';
import { LocationTabs } from '../location-tabs';
import { Button, Flag, LoadError, Loading, PageTitle } from '../ui';
import { useUrlState } from '../use-url-state';
import { WeekNav } from '../week-nav';
import { ChangeLog } from './change-log';
import type { Week } from './shift-card';
import { ShiftDialog, type ShiftDraft } from './shift-dialog';
import { CopyDialog, type Move, MoveDialog, PublishDialog } from './week-dialogs';
import { WeekGrid } from './week-grid';

function Summary({ week }: { week: Week }) {
  if (!week.totals) return null;
  const open = week.shifts.filter((shift) => !shift.employeeId).length;
  const warnings = week.shifts.filter((shift) => shift.issues.length > 0).length;
  const gaps = (week.coverage ?? []).flatMap((role) => role.days).flatMap((day) => day.gaps);
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      {week.status === 'PUBLISHED' ? (
        <span>
          <Flag tone="green">Published</Flag>{' '}
          {week.publishedAt && (
            <span className="text-stone-600">
              {formatInstant(week.publishedAt, week.location.timeZone)}
            </span>
          )}
        </span>
      ) : (
        <span>
          <Flag tone="beet">Draft</Flag>{' '}
          <span className="text-stone-600">Staff cannot see this week yet</span>
        </span>
      )}
      <span>{formatHours(week.totals.plannedMin)} planned</span>
      <span>{formatEuros(week.totals.costCents)} labour cost</span>
      <span className={gaps.length > 0 ? 'font-medium text-red-800' : ''}>
        {pluralize(gaps.length, 'gap')} in coverage
      </span>
      <span>{pluralize(open, 'open shift')}</span>
      <span>{pluralize(warnings, 'shift')} with warnings</span>
    </p>
  );
}

export function ScheduleView() {
  const trpc = useTRPC();
  const { week: weekStart, locationId, set } = useUrlState();
  const query = useQuery(trpc.schedule.week.queryOptions({ locationId, weekStart }));
  const week = query.data;
  const [draft, setDraft] = useState<ShiftDraft | null>(null);
  const [dialog, setDialog] = useState<'publish' | 'copy' | null>(null);
  const [move, setMove] = useState<Move | null>(null);
  const moving = useMutation(
    trpc.shift.move.mutationOptions({ onSuccess: useSaved(() => setMove(null)) }),
  );

  function startMove(next: Move, accepted: string[] = []) {
    setMove(next);
    moving.mutate({ id: next.shiftId, day: next.day, employeeId: next.employeeId, accepted });
  }

  return (
    <>
      <PageTitle
        title="Schedule"
        actions={
          <>
            <LocationTabs value={locationId} onChange={(location) => set({ location })} />
            <WeekNav week={weekStart} onChange={(next) => set({ week: next })} />
          </>
        }
      />
      {query.isPending && <Loading />}
      {query.error && <LoadError error={query.error} />}
      {week && !week.visible && (
        <p className="rounded-lg border border-stone-300 bg-white px-4 py-16 text-center text-sm text-stone-600">
          This week is not published yet.
        </p>
      )}
      {week?.visible && (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <Summary week={week} />
            {week.canEdit && (
              <div className="flex gap-2">
                {week.status === 'DRAFT' && week.previousShifts > 0 && (
                  <Button onClick={() => setDialog('copy')}>Copy previous week</Button>
                )}
                {week.status === 'DRAFT' && week.shifts.length > 0 && (
                  <Button look="primary" onClick={() => setDialog('publish')}>
                    Publish
                  </Button>
                )}
              </div>
            )}
          </div>
          <WeekGrid
            week={week}
            movingId={moving.isPending ? (move?.shiftId ?? null) : null}
            onOpen={(shift) => setDraft({ day: shift.day, employeeId: shift.employeeId, shift })}
            onAdd={(day, employeeId) =>
              setDraft({
                day,
                employeeId,
                shift: null,
                role: week.people.find((person) => person.id === employeeId)?.roles[0],
              })
            }
            onMove={(shift, day, employeeId) =>
              startMove({
                shiftId: shift.id,
                day,
                employeeId,
                name: week.people.find((person) => person.id === employeeId)?.name ?? 'open shifts',
              })
            }
          />
          {week.canEdit && week.status === 'PUBLISHED' && <ChangeLog week={week} />}
          {draft && (
            <ShiftDialog
              locationId={week.location.id}
              weekStart={week.weekStart}
              draft={draft}
              onClose={() => setDraft(null)}
            />
          )}
          {dialog === 'publish' && <PublishDialog week={week} onClose={() => setDialog(null)} />}
          {dialog === 'copy' && <CopyDialog week={week} onClose={() => setDialog(null)} />}
          {move && moving.error && (
            <MoveDialog
              move={move}
              error={moving.error}
              pending={moving.isPending}
              onAccept={(codes) => startMove(move, codes)}
              onClose={() => {
                setMove(null);
                moving.reset();
              }}
            />
          )}
        </>
      )}
    </>
  );
}
