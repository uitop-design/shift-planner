'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { formatHours, formatRange } from '@/lib/clock-time';
import { formatDay, WEEKDAYS, weekdayName, weekdayOf } from '@/lib/days';
import { ROLE_LABELS, ROLES } from '@/lib/labels';
import { useTRPC } from '@/lib/trpc';
import { useSaved } from '../form';
import { LocationTabs } from '../location-tabs';
import { Button, Empty, LoadError, Loading, PageTitle, Panel, RoleName } from '../ui';
import { useUrlState } from '../use-url-state';
import { ClosureDialog, NeedDialog, type NeedDraft } from './need-dialogs';

export function StaffingView() {
  const trpc = useTRPC();
  const { locationId, set } = useUrlState();
  const query = useQuery(trpc.staffing.get.queryOptions({ locationId }));
  const [draft, setDraft] = useState<NeedDraft | null>(null);
  const [closing, setClosing] = useState(false);
  const reopen = useMutation(
    trpc.staffing.removeClosure.mutationOptions({ onSuccess: useSaved() }),
  );
  const data = query.data;

  return (
    <>
      <PageTitle
        title="Staffing needs"
        actions={<LocationTabs value={locationId} onChange={(location) => set({ location })} />}
      >
        How many people each role needs on a normal week. The schedule shows a gap wherever fewer
        are planned.
      </PageTitle>
      {query.isPending && <Loading />}
      {query.error && <LoadError error={query.error} />}
      {data && (
        <>
          <div className="overflow-x-auto rounded-lg border border-stone-300 bg-white">
            <table className="w-full min-w-[900px] table-fixed text-sm">
              <thead>
                <tr className="border-b border-stone-300 text-left">
                  <th className="w-36 px-3 py-2 text-xs font-medium text-stone-600">Role</th>
                  {WEEKDAYS.map((label) => (
                    <th key={label} className="border-l border-stone-200 px-2 py-2 font-display">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {ROLES.map((role) => (
                  <tr key={role}>
                    <th scope="row" className="px-3 py-2.5 text-left align-top font-medium">
                      <RoleName role={role} />
                    </th>
                    {WEEKDAYS.map((label, index) => {
                      const weekday = index + 1;
                      return (
                        <td
                          key={label}
                          className="group space-y-1 border-l border-stone-200 p-1.5 align-top"
                        >
                          {data.needs
                            .filter((need) => need.role === role && need.weekday === weekday)
                            .map((need) => (
                              <button
                                key={need.id}
                                type="button"
                                onClick={() => setDraft({ role, weekday, need })}
                                className="flex w-full items-center justify-between rounded border border-stone-300 px-1.5 py-1 text-left text-[13px] tabular-nums hover:border-crust focus-visible:outline-2 focus-visible:outline-beet"
                              >
                                {formatRange(need.startMin, need.endMin)}
                                <span className="font-bold">×{need.count}</span>
                              </button>
                            ))}
                          <button
                            type="button"
                            aria-label={`Add a need for ${ROLE_LABELS[role]} on ${label}`}
                            onClick={() => setDraft({ role, weekday, need: null })}
                            className="w-full rounded border border-dashed border-stone-300 text-stone-500 group-hover:border-beet group-hover:text-beet focus-visible:outline-2 focus-visible:outline-beet"
                          >
                            +
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-crust text-left text-xs">
                  <th className="px-3 py-2 font-medium">Hours per day</th>
                  {WEEKDAYS.map((label, index) => (
                    <td key={label} className="border-l border-stone-200 px-2 py-2 tabular-nums">
                      {formatHours(
                        data.needs
                          .filter((need) => need.weekday === index + 1)
                          .reduce(
                            (sum, need) => sum + (need.endMin - need.startMin) * need.count,
                            0,
                          ),
                      )}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
          <Panel
            title="Closed days"
            className="mt-6 max-w-2xl"
            aside={
              <Button small onClick={() => setClosing(true)}>
                Add a closed day
              </Button>
            }
          >
            {data.closures.length === 0 ? (
              <Empty>No closed days ahead.</Empty>
            ) : (
              <ul className="divide-y divide-stone-200 text-sm">
                {data.closures.map((closure) => (
                  <li key={closure.id} className="flex items-center gap-4 px-4 py-2.5">
                    <span className="w-36 font-medium">
                      {weekdayName(weekdayOf(closure.day))} {formatDay(closure.day)}
                    </span>
                    <span className="flex-1">{closure.reason}</span>
                    <Button
                      small
                      disabled={reopen.isPending}
                      onClick={() => reopen.mutate({ id: closure.id })}
                    >
                      Open again
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          {draft && (
            <NeedDialog locationId={locationId} draft={draft} onClose={() => setDraft(null)} />
          )}
          {closing && <ClosureDialog locationId={locationId} onClose={() => setClosing(false)} />}
        </>
      )}
    </>
  );
}
