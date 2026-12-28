'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import { formatEnd, formatHours, formatMinutes, formatRange } from '@/lib/clock-time';
import {
  type Day,
  formatDayRange,
  formatShortDay,
  WEEKDAYS,
  weekDays,
  weekdayName,
} from '@/lib/days';
import { ROLE_LABELS, TIME_OFF_LABELS } from '@/lib/labels';
import { formatCents } from '@/lib/money';
import { useTRPC } from '@/lib/trpc';
import { useSaved } from '../form';
import { SwapDialog, TimeOffDialog } from '../requests/request-dialogs';
import { useSession } from '../session-context';
import {
  Button,
  Empty,
  Flag,
  IssueList,
  LoadError,
  Loading,
  PageTitle,
  Panel,
  ROLE_COLORS,
  RoleName,
} from '../ui';
import { useUrlState } from '../use-url-state';
import { WeekNav } from '../week-nav';
import { EditPersonDialog, type Person, UnavailabilityDialog } from './person-dialogs';

type PersonShift = Person['weeks'][number]['shifts'][number];

function ShiftBlock({ shift, onSwap }: { shift: PersonShift; onSwap: () => void }) {
  return (
    <div
      className={`flex rounded border text-left ${shift.draft ? 'border-dashed border-stone-400' : 'border-stone-300'}`}
      title={shift.note || undefined}
    >
      <span className={`w-1 shrink-0 rounded-l ${ROLE_COLORS[shift.role].bg}`} />
      <span className="min-w-0 flex-1 px-1.5 py-1 text-xs text-stone-600">
        <span className="block text-[13px] font-semibold text-crust tabular-nums">
          {formatRange(shift.startMin, shift.endMin)}
        </span>
        <span className="block">{ROLE_LABELS[shift.role]}</span>
        <span className="block truncate">{shift.place}</span>
        {shift.draft && <span className="block">Draft</span>}
        {shift.inRequest && <span className="block text-beet">Swap requested</span>}
        {shift.canSwap && (
          <button
            type="button"
            onClick={onSwap}
            className="mt-0.5 text-left font-medium text-beet hover:underline focus-visible:outline-2 focus-visible:outline-beet"
          >
            Give or swap
          </button>
        )}
      </span>
    </div>
  );
}

function Calendar({ person, onSwap }: { person: Person; onSwap: (id: string) => void }) {
  const { today } = useSession();
  const offOn = (day: Day) =>
    person.timeOff.find((off) => off.firstDay <= day && day <= off.lastDay);
  return (
    <div className="overflow-x-auto rounded-lg border border-stone-300 bg-white">
      <table className="w-full min-w-[820px] table-fixed">
        <thead>
          <tr className="border-b border-stone-300 text-left text-sm">
            <th className="w-24 px-3 py-2 text-xs font-medium text-stone-600">Week</th>
            {WEEKDAYS.map((label) => (
              <th key={label} className="border-l border-stone-200 px-2 py-2 font-display">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-200">
          {person.weeks.map((week) => (
            <tr key={week.weekStart}>
              <th scope="row" className="px-3 py-2 text-left align-top text-sm font-medium">
                {formatShortDay(week.weekStart)}
                <span className="block text-xs font-normal text-stone-600 tabular-nums">
                  {formatHours(week.totalMin)}
                </span>
              </th>
              {weekDays(week.weekStart).map((day) => {
                const off = offOn(day);
                return (
                  <td
                    key={day}
                    className={`h-24 space-y-1 border-l border-stone-200 p-1 align-top ${
                      off?.status === 'APPROVED' ? 'hatched' : ''
                    }`}
                  >
                    <span
                      className={`inline-block rounded px-1 text-xs tabular-nums ${
                        day === today ? 'bg-beet font-semibold text-white' : 'text-stone-600'
                      }`}
                    >
                      {Number(day.slice(8))}
                    </span>
                    {off && (
                      <span className="block px-1 text-xs text-stone-600">
                        {TIME_OFF_LABELS[off.type]}
                        {off.status === 'PENDING' && ', pending'}
                      </span>
                    )}
                    {week.shifts
                      .filter((shift) => shift.day === day)
                      .map((shift) => (
                        <ShiftBlock key={shift.id} shift={shift} onSwap={() => onSwap(shift.id)} />
                      ))}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-4 py-2.5">
      <dt className="text-stone-600">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}

function Availability({ person }: { person: Person }) {
  const trpc = useTRPC();
  const [adding, setAdding] = useState(false);
  const remove = useMutation(
    trpc.people.removeUnavailability.mutationOptions({ onSuccess: useSaved() }),
  );
  return (
    <Panel
      title="Cannot work"
      aside={
        <Button small onClick={() => setAdding(true)}>
          Add hours
        </Button>
      }
    >
      {person.unavailability.length === 0 ? (
        <Empty>Available at any time.</Empty>
      ) : (
        <ul className="divide-y divide-stone-200 text-sm">
          {person.unavailability.map((entry) => (
            <li key={entry.id} className="flex items-center gap-3 px-4 py-2">
              <span className="w-8 font-medium">{weekdayName(entry.weekday)}</span>
              <span className="flex-1">
                <span className="tabular-nums">
                  {formatMinutes(entry.startMin)}–{formatEnd(entry.endMin)}
                </span>
                {entry.reason && (
                  <span className="block text-xs text-stone-600">{entry.reason}</span>
                )}
              </span>
              <Button
                small
                disabled={remove.isPending}
                onClick={() => remove.mutate({ id: entry.id })}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      {adding && <UnavailabilityDialog employeeId={person.id} onClose={() => setAdding(false)} />}
    </Panel>
  );
}

/** Personal schedule. The same page is "My shifts" for staff and the person page for managers. */
export function PersonView({ id }: { id: string }) {
  const trpc = useTRPC();
  const { week, set } = useUrlState();
  const query = useQuery(trpc.people.get.queryOptions({ id, weekStart: week }));
  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [swapping, setSwapping] = useState<string | null>(null);

  if (query.isPending) return <Loading />;
  if (query.error) return <LoadError error={query.error} />;
  const person = query.data;
  const flagged = person.weeks.flatMap((entry) =>
    entry.shifts.filter((shift) => shift.issues.length > 0),
  );

  return (
    <>
      {person.canEdit && (
        <Link href="/people" className="mb-3 inline-block text-sm text-stone-600 hover:text-beet">
          ← All people
        </Link>
      )}
      <PageTitle
        title={person.isMe && !person.canEdit ? 'My shifts' : person.name}
        actions={
          <>
            <WeekNav week={week} onChange={(next) => set({ week: next })} />
            {person.isMe && <Button onClick={() => setAsking(true)}>Ask for time off</Button>}
            {person.canEdit && (
              <Button look="primary" onClick={() => setEditing(true)}>
                Edit
              </Button>
            )}
          </>
        }
      >
        {person.home.name} {person.isManager && <Flag tone="beet">Manager</Flag>}
      </PageTitle>
      <div className="grid items-start gap-6 max-xl:grid-cols-1 xl:grid-cols-[1fr_17rem]">
        <Calendar person={person} onSwap={setSwapping} />
        <div className="space-y-6">
          <Panel title="Contract">
            <dl className="divide-y divide-stone-200 text-sm">
              <Row label="Per week">{formatHours(person.contractMin)}</Row>
              <Row label="Hourly rate">{formatCents(person.rateCents)}</Row>
              <Row label="Trained as">
                {person.roles.length === 0 && 'Not on the schedule'}
                {person.roles.map((role) => (
                  <span key={role} className="block">
                    <RoleName role={role} />
                  </span>
                ))}
              </Row>
            </dl>
          </Panel>
          <Availability person={person} />
          {person.timeOff.length > 0 && (
            <Panel title="Time off">
              <ul className="divide-y divide-stone-200 text-sm">
                {person.timeOff.map((off) => (
                  <li key={off.id} className="px-4 py-2.5">
                    {formatDayRange(off.firstDay, off.lastDay)}
                    <span className="flex items-center justify-between text-xs text-stone-600">
                      {TIME_OFF_LABELS[off.type]}
                      <Flag tone={off.status === 'APPROVED' ? 'green' : 'amber'}>
                        {off.status === 'APPROVED' ? 'Approved' : 'Pending'}
                      </Flag>
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          {flagged.length > 0 && (
            <Panel title="Rule warnings">
              <ul className="space-y-3 p-3 text-sm">
                {flagged.map((shift) => (
                  <li key={shift.id}>
                    <p className="mb-1 text-xs text-stone-600">
                      {formatShortDay(shift.day)}, {formatRange(shift.startMin, shift.endMin)}
                    </p>
                    <IssueList issues={shift.issues} />
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
      {editing && <EditPersonDialog person={person} onClose={() => setEditing(false)} />}
      {asking && <TimeOffDialog onClose={() => setAsking(false)} />}
      {swapping && <SwapDialog shiftId={swapping} onClose={() => setSwapping(null)} />}
    </>
  );
}
