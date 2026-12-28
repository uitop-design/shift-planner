'use client';

import { useQuery } from '@tanstack/react-query';
import { formatHours, formatInstant } from '@/lib/clock-time';
import { pluralize } from '@/lib/labels';
import { formatEuros } from '@/lib/money';
import { useTRPC } from '@/lib/trpc';
import { LocationTabs } from '../location-tabs';
import { Flag, LoadError, Loading, PageTitle } from '../ui';
import { useUrlState } from '../use-url-state';
import { WeekNav } from '../week-nav';
import type { Week } from './shift-card';
import { WeekGrid } from './week-grid';

function Summary({ week }: { week: Week }) {
  if (!week.totals) return null;
  const open = week.shifts.filter((shift) => !shift.employeeId).length;
  const warnings = week.shifts.filter((shift) => shift.issues.length > 0).length;
  const gaps = (week.coverage ?? []).flatMap((role) => role.days).flatMap((day) => day.gaps);
  return (
    <p className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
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
          <Summary week={week} />
          <WeekGrid
            week={week}
            movingId={null}
            onOpen={() => {}}
            onAdd={() => {}}
            onMove={() => {}}
          />
        </>
      )}
    </>
  );
}
