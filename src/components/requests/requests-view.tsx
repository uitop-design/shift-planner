'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { formatInstant } from '@/lib/clock-time';
import { formatDayRange } from '@/lib/days';
import { SWAP_STATUS_LABELS, TIME_OFF_LABELS, TIME_OFF_STATUS_LABELS } from '@/lib/labels';
import { useTRPC } from '@/lib/trpc';
import { useSession } from '../session-context';
import { Button, Empty, Flag, LoadError, Loading, PageTitle, Panel, table } from '../ui';
import { TimeOffDialog } from './request-dialogs';
import { SWAP_TONES, type Swap, SwapCard } from './swap-card';
import { TIME_OFF_TONES, TimeOffCard, type TimeOffRequest } from './time-off-card';

function History({
  swaps,
  timeOff,
  zone,
}: {
  swaps: Swap[];
  timeOff: TimeOffRequest[];
  zone: string;
}) {
  const rows = [
    ...swaps.map((swap) => ({
      id: swap.id,
      who: swap.requester.name,
      what: swap.wanted
        ? `Swap with ${swap.colleague.name}: ${swap.offered} for ${swap.wanted}`
        : `Hand over to ${swap.colleague.name}: ${swap.offered}`,
      flag: <Flag tone={SWAP_TONES[swap.status]}>{SWAP_STATUS_LABELS[swap.status]}</Flag>,
      at: swap.decidedAt ?? swap.createdAt,
      by: swap.decidedBy ?? (swap.status === 'DECLINED' ? swap.colleague.name : ''),
      note: swap.decisionNote,
    })),
    ...timeOff.map((off) => ({
      id: off.id,
      who: off.person.name,
      what: `${TIME_OFF_LABELS[off.type]}, ${formatDayRange(off.firstDay, off.lastDay)}`,
      flag: <Flag tone={TIME_OFF_TONES[off.status]}>{TIME_OFF_STATUS_LABELS[off.status]}</Flag>,
      at: off.decidedAt ?? off.createdAt,
      by: off.decidedBy ?? '',
      note: off.decisionNote,
    })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());

  return (
    <Panel title="Decided" className="mt-6">
      {rows.length === 0 ? (
        <Empty>Nothing has been decided yet.</Empty>
      ) : (
        <div className="overflow-x-auto">
          <table className={`${table.root} min-w-[800px]`}>
            <thead className={table.head}>
              <tr>
                <th>Who</th>
                <th>Request</th>
                <th>Outcome</th>
                <th>Decided</th>
              </tr>
            </thead>
            <tbody className={`${table.body} [&_td]:align-top`}>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td className="font-medium whitespace-nowrap">{row.who}</td>
                  <td>
                    {row.what}
                    {row.note && <span className="block text-xs text-stone-600">{row.note}</span>}
                  </td>
                  <td>{row.flag}</td>
                  <td className="whitespace-nowrap">
                    {formatInstant(row.at, zone)}
                    <span className="block text-xs text-stone-600">{row.by}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

export function RequestsView() {
  const trpc = useTRPC();
  const { user, locations } = useSession();
  const swaps = useQuery(trpc.swap.list.queryOptions());
  const timeOff = useQuery(trpc.timeOff.list.queryOptions());
  const [asking, setAsking] = useState(false);
  const zone = locations.find((place) => place.id === user.homeLocationId)?.timeZone ?? 'UTC';
  const error = swaps.error ?? timeOff.error;

  // What the current user can act on comes first
  const openSwaps = (swaps.data ?? [])
    .filter((swap) => swap.status === 'ASKED' || swap.status === 'AGREED')
    .sort((a, b) => Number(b.canDecide || b.canAnswer) - Number(a.canDecide || a.canAnswer));
  const openTimeOff = (timeOff.data ?? [])
    .filter((off) => off.status === 'PENDING')
    .sort((a, b) => Number(b.canDecide) - Number(a.canDecide));
  const upcoming = user.isManager
    ? []
    : (timeOff.data ?? []).filter((off) => off.status === 'APPROVED' && off.canCancel);

  return (
    <>
      <PageTitle
        title="Requests"
        actions={<Button onClick={() => setAsking(true)}>Ask for time off</Button>}
      >
        {user.isManager
          ? 'Swaps come to you once the colleague has agreed.'
          : 'To give away or swap a shift, open My shifts.'}
      </PageTitle>
      {error && <LoadError error={error} />}
      {(swaps.isPending || timeOff.isPending) && !error && <Loading />}
      {swaps.data && timeOff.data && (
        <>
          <div className="grid items-start gap-6 max-lg:grid-cols-1 lg:grid-cols-2">
            <Panel title="Shift swaps" aside={`${openSwaps.length} open`}>
              {openSwaps.length === 0 ? (
                <Empty>No open swap requests.</Empty>
              ) : (
                <ul className="divide-y divide-stone-200">
                  {openSwaps.map((swap) => (
                    <SwapCard key={swap.id} swap={swap} zone={zone} />
                  ))}
                </ul>
              )}
            </Panel>
            <Panel title="Time off" aside={`${openTimeOff.length} open`}>
              {openTimeOff.length + upcoming.length === 0 ? (
                <Empty>No open time-off requests.</Empty>
              ) : (
                <ul className="divide-y divide-stone-200">
                  {[...openTimeOff, ...upcoming].map((request) => (
                    <TimeOffCard key={request.id} request={request} zone={zone} />
                  ))}
                </ul>
              )}
            </Panel>
          </div>
          <History
            swaps={swaps.data.filter((swap) => swap.status !== 'ASKED' && swap.status !== 'AGREED')}
            timeOff={timeOff.data.filter((off) => off.status !== 'PENDING')}
            zone={zone}
          />
        </>
      )}
      {asking && <TimeOffDialog onClose={() => setAsking(false)} />}
    </>
  );
}
