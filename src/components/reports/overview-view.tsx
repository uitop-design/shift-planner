'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { formatHours, formatInstant, formatRange } from '@/lib/clock-time';
import { type Day, formatDayRange, formatWeekday } from '@/lib/days';
import { pluralize } from '@/lib/labels';
import { formatEuros } from '@/lib/money';
import { type RouterOutputs, useTRPC } from '@/lib/trpc';
import { useSession } from '../session-context';
import { Empty, Flag, LoadError, Loading, PageTitle, Panel, RoleName, table } from '../ui';
import { useUrlState } from '../use-url-state';
import { WeekNav } from '../week-nav';
import { CostChart } from './cost-chart';

type Overview = RouterOutputs['report']['overview'];
type Place = Overview['places'][number];

function scheduleLink(locationId: string, week: Day) {
  return `/schedule?location=${locationId}&week=${week}`;
}

function CoverageBar({ place }: { place: Place }) {
  if (place.neededMin === 0) return <span className="text-stone-600">No needs set</span>;
  const share = place.staffedMin / place.neededMin;
  // Never round a week with a gap up to 100 %
  const percent = share === 1 ? 100 : Math.min(99, Math.round(share * 100));
  return (
    <span className="flex items-center gap-3">
      <span className="h-2 w-28 overflow-hidden rounded-full bg-red-200">
        <span className="block h-full bg-emerald-600" style={{ width: `${share * 100}%` }} />
      </span>
      <span className="tabular-nums">{percent}%</span>
    </span>
  );
}

function Places({ places, week }: { places: Place[]; week: Day }) {
  const sum = (pick: (place: Place) => number) =>
    places.reduce((total, place) => total + pick(place), 0);
  return (
    <Panel>
      <div className="overflow-x-auto">
        <table className={`${table.root} min-w-[820px]`}>
          <thead className={table.head}>
            <tr>
              <th>Location</th>
              <th>Week</th>
              <th>Needs covered</th>
              <th className="text-right">Gaps</th>
              <th className="text-right">Open shifts</th>
              <th className="text-right">Planned</th>
              <th className="text-right">Labour cost</th>
            </tr>
          </thead>
          <tbody className={`${table.body} [&_td]:tabular-nums`}>
            {places.map((place) => (
              <tr key={place.id}>
                <td>
                  <Link
                    href={scheduleLink(place.id, week)}
                    className="font-medium hover:text-beet hover:underline"
                  >
                    {place.name}
                  </Link>
                </td>
                <td>
                  {place.status === null && <Flag tone="grey">Not started</Flag>}
                  {place.status === 'DRAFT' && <Flag tone="beet">Draft</Flag>}
                  {place.status === 'PUBLISHED' && <Flag tone="green">Published</Flag>}
                </td>
                <td>
                  <CoverageBar place={place} />
                </td>
                <td
                  className={`text-right ${place.gaps.length > 0 ? 'font-medium text-red-800' : ''}`}
                >
                  {place.gaps.length}
                </td>
                <td className="text-right">{place.openShifts}</td>
                <td className="text-right">{formatHours(place.plannedMin)}</td>
                <td className="text-right">{formatEuros(place.costCents)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-crust font-semibold tabular-nums [&_td]:px-4 [&_td]:py-2.5">
            <tr>
              <td colSpan={3}>All locations</td>
              <td className="text-right">{sum((place) => place.gaps.length)}</td>
              <td className="text-right">{sum((place) => place.openShifts)}</td>
              <td className="text-right">{formatHours(sum((place) => place.plannedMin))}</td>
              <td className="text-right">{formatEuros(sum((place) => place.costCents))}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </Panel>
  );
}

function Gaps({ places, week }: { places: Place[]; week: Day }) {
  const gaps = places
    .flatMap((place) => place.gaps.map((gap) => ({ ...gap, place })))
    .sort((a, b) => a.day.localeCompare(b.day) || a.startMin - b.startMin);
  return (
    <Panel title="Coverage gaps" aside={gaps.length > 0 && pluralize(gaps.length, 'gap')}>
      {gaps.length === 0 ? (
        <Empty>Every need of this week is covered.</Empty>
      ) : (
        <ul className="max-h-96 divide-y divide-stone-200 overflow-y-auto text-sm">
          {gaps.map((gap) => (
            <li key={`${gap.place.id}-${gap.role}-${gap.day}-${gap.startMin}`}>
              <Link
                href={scheduleLink(gap.place.id, week)}
                className="flex flex-wrap items-center gap-x-4 px-4 py-2 hover:bg-beet-soft"
              >
                <span className="w-24 shrink-0 font-medium">{formatWeekday(gap.day)}</span>
                <span className="w-24 shrink-0 tabular-nums">
                  {formatRange(gap.startMin, gap.endMin)}
                </span>
                <span className="flex flex-1 items-center gap-1.5">
                  {gap.people} ×
                  <RoleName role={gap.role} />
                </span>
                <span className="text-stone-600">{gap.place.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function Pending({ pending, zone }: { pending: Overview['pending']; zone: string }) {
  return (
    <Panel
      title="Waiting for a decision"
      aside={
        <Link href="/requests" className="font-medium text-beet hover:underline">
          All requests
        </Link>
      }
    >
      {pending.length === 0 ? (
        <Empty>Nothing is waiting.</Empty>
      ) : (
        <ul className="divide-y divide-stone-200 text-sm">
          {pending.map((entry) => (
            <li key={entry.id} className="px-4 py-2.5">
              <span className="flex justify-between gap-3">
                <span className="font-medium">{entry.who}</span>
                <span className="text-xs leading-5 text-stone-600">
                  {formatInstant(entry.createdAt, zone).split(',')[0]}
                </span>
              </span>
              {entry.what}
              <span className="block text-xs text-stone-600">
                {entry.kind === 'swap'
                  ? entry.detail
                  : formatDayRange(entry.firstDay, entry.lastDay)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export function OverviewView() {
  const trpc = useTRPC();
  const { user, locations } = useSession();
  const { week, set } = useUrlState();
  const query = useQuery(
    trpc.report.overview.queryOptions(
      { weekStart: week },
      { placeholderData: (previous) => previous },
    ),
  );
  const zone = locations.find((place) => place.id === user.homeLocationId)?.timeZone ?? 'UTC';
  const data = query.data;

  return (
    <>
      <PageTitle
        title="Overview"
        actions={<WeekNav week={week} onChange={(next) => set({ week: next })} />}
      />
      {query.isPending && <Loading />}
      {query.error && <LoadError error={query.error} />}
      {data && (
        <div className={`space-y-6 ${query.isPlaceholderData ? 'opacity-60' : ''}`}>
          <Places places={data.places} week={week} />
          <div className="grid items-start gap-6 max-xl:grid-cols-1 xl:grid-cols-[1fr_22rem]">
            <div className="min-w-0 space-y-6">
              <Panel title="Labour cost per week">
                <CostChart
                  trend={data.trend}
                  places={data.places}
                  selected={week}
                  onPick={(next) => set({ week: next })}
                />
              </Panel>
              <Gaps places={data.places} week={week} />
            </div>
            <Pending pending={data.pending} zone={zone} />
          </div>
        </div>
      )}
    </>
  );
}
