'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { formatHours } from '@/lib/clock-time';
import { formatDayRange } from '@/lib/days';
import { formatCents } from '@/lib/money';
import { useTRPC } from '@/lib/trpc';
import { inputClass } from '../form';
import { useSession } from '../session-context';
import {
  Empty,
  Flag,
  LoadError,
  Loading,
  PageTitle,
  Panel,
  PersonLink,
  RoleName,
  table,
} from '../ui';

/** Planned hours of the week drawn against the contract. The mark is the contract itself. */
function HoursBar({ plannedMin, contractMin }: { plannedMin: number; contractMin: number }) {
  const scale = Math.max(plannedMin, contractMin, 1) * 1.05;
  const over = plannedMin > contractMin;
  return (
    <span className="flex items-center gap-3">
      <span className="relative h-2 w-32 rounded-full bg-stone-200">
        <span
          className={`absolute inset-y-0 left-0 rounded-full ${over ? 'bg-amber-500' : 'bg-stone-500'}`}
          style={{ width: `${(plannedMin / scale) * 100}%` }}
        />
        <span
          className="absolute -inset-y-1 w-0.5 bg-crust"
          style={{ left: `${(contractMin / scale) * 100}%` }}
        />
      </span>
      <span className="tabular-nums">
        {Number((plannedMin / 60).toFixed(2))} of {formatHours(contractMin)}
      </span>
      {over && <Flag tone="amber">over</Flag>}
    </span>
  );
}

export function PeopleView() {
  const trpc = useTRPC();
  const { locations } = useSession();
  const [search, setSearch] = useState('');
  const query = useQuery(trpc.people.list.queryOptions());
  const needle = search.trim().toLowerCase();
  const people = (query.data ?? []).filter((person) => person.name.toLowerCase().includes(needle));

  return (
    <>
      <PageTitle
        title="People"
        actions={
          <div className="w-64">
            <input
              type="search"
              aria-label="Search people"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name"
              className={inputClass}
            />
          </div>
        }
      >
        Hours planned this week in all locations, against the contract.
      </PageTitle>
      {query.isPending && <Loading />}
      {query.error && <LoadError error={query.error} />}
      {query.data && people.length === 0 && (
        <Panel>
          <Empty>Nobody matches this search.</Empty>
        </Panel>
      )}
      <div className="space-y-6">
        {locations.map((location) => {
          const group = people.filter((person) => person.homeLocationId === location.id);
          if (group.length === 0) return null;
          return (
            <Panel key={location.id} title={location.name}>
              <div className="overflow-x-auto">
                <table className={`${table.root} min-w-[900px] table-fixed`}>
                  <thead className={table.head}>
                    <tr>
                      <th className="w-60">Name</th>
                      <th>Roles</th>
                      <th className="w-80">This week</th>
                      <th className="w-52">Next time off</th>
                      <th className="w-28 text-right">Hourly rate</th>
                    </tr>
                  </thead>
                  <tbody className={table.body}>
                    {group.map((person) => (
                      <tr key={person.id}>
                        <td>
                          <PersonLink id={person.id} name={person.name} />{' '}
                          {person.isManager && <Flag tone="beet">Manager</Flag>}
                        </td>
                        <td>
                          <span className="flex flex-wrap gap-x-4 gap-y-1">
                            {person.roles.map((role) => (
                              <RoleName key={role} role={role} />
                            ))}
                            {person.roles.length === 0 && (
                              <span className="text-stone-600">Not on the schedule</span>
                            )}
                          </span>
                        </td>
                        <td>
                          {person.roles.length > 0 && (
                            <HoursBar
                              plannedMin={person.plannedMin}
                              contractMin={person.contractMin}
                            />
                          )}
                        </td>
                        <td className="text-stone-600">
                          {person.nextOff &&
                            formatDayRange(person.nextOff.firstDay, person.nextOff.lastDay)}
                        </td>
                        <td className="text-right tabular-nums">{formatCents(person.rateCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          );
        })}
      </div>
    </>
  );
}
