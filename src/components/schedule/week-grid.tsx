'use client';

import { type DragEvent, type ReactNode, useState } from 'react';
import { formatHours } from '@/lib/clock-time';
import { type Day, formatShortDay, WEEKDAYS, weekDays } from '@/lib/days';
import { useSession } from '../session-context';
import { PersonLink } from '../ui';
import { CoverageRows } from './coverage-rows';
import { ShiftCard, type Week, type WeekShift } from './shift-card';

type Person = Week['people'][number];

function PersonCell({ person, link }: { person: Person; link: boolean }) {
  const { hours } = person;
  const over = hours !== null && hours.plannedMin > hours.contractMin;
  return (
    <th scope="row" className="px-3 py-1.5 text-left align-top text-sm font-normal">
      {link ? (
        <PersonLink id={person.id} name={person.name} />
      ) : (
        <span className="font-medium">{person.name}</span>
      )}
      {hours && (
        <span
          className={`block text-xs tabular-nums ${over ? 'font-semibold text-amber-800' : 'text-stone-600'}`}
        >
          {Number((hours.plannedMin / 60).toFixed(2))} of {formatHours(hours.contractMin)}
          {over && ', over'}
        </span>
      )}
      {person.visitorFrom && (
        <span className="block text-xs text-stone-600">from {person.visitorFrom}</span>
      )}
    </th>
  );
}

/** People by days. Dropping a shift on a cell moves it to that person and day. */
export function WeekGrid({
  week,
  movingId,
  onOpen,
  onAdd,
  onMove,
}: {
  week: Week;
  movingId: string | null;
  onOpen: (shift: WeekShift) => void;
  onAdd: (day: Day, employeeId: string | null) => void;
  onMove: (shift: WeekShift, day: Day, employeeId: string | null) => void;
}) {
  const { today } = useSession();
  const [dragged, setDragged] = useState<WeekShift | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const days = weekDays(week.weekStart);

  function cell(day: Day, employeeId: string | null, label: string, extra?: ReactNode) {
    const key = `${employeeId ?? 'open'}-${day}`;
    const shifts = week.shifts.filter((s) => s.day === day && s.employeeId === employeeId);
    const closed = week.closures.some((closure) => closure.day === day);
    const off = week.people
      .find((person) => person.id === employeeId)
      ?.daysOff.find((entry) => entry.day === day);
    // A second shift on one day is rare, so only the open row keeps the button below its shifts
    const canAdd =
      week.canEdit && (employeeId === null || (shifts.length === 0 && !extra && !off?.approved));
    const drop = week.canEdit
      ? {
          onDragOver: (event: DragEvent) => {
            if (!dragged) return;
            event.preventDefault();
            setTarget(key);
          },
          onDragLeave: () => setTarget((current) => (current === key ? null : current)),
          onDrop: (event: DragEvent) => {
            event.preventDefault();
            setTarget(null);
            if (dragged && (dragged.day !== day || dragged.employeeId !== employeeId)) {
              onMove(dragged, day, employeeId);
            }
          },
        }
      : {};
    return (
      <td
        key={day}
        {...drop}
        className={`group h-13 border-l border-stone-200 p-1 align-top ${
          closed || off?.approved ? 'hatched' : ''
        } ${target === key ? 'bg-beet-soft outline-2 -outline-offset-2 outline-beet' : ''}`}
      >
        <div className="space-y-1">
          {off && (
            <span className="block px-1 text-xs text-stone-600">
              {off.approved ? 'Time off' : 'Asked for time off'}
            </span>
          )}
          {extra}
          {shifts.map((shift) => (
            <ShiftCard
              key={shift.id}
              shift={shift}
              editable={week.canEdit}
              moving={movingId === shift.id}
              onOpen={() => onOpen(shift)}
              onDragStart={() => setDragged(shift)}
              onDragEnd={() => {
                setDragged(null);
                setTarget(null);
              }}
            />
          ))}
          {canAdd && (
            <button
              type="button"
              onClick={() => onAdd(day, employeeId)}
              aria-label={`Add a shift, ${label}, ${formatShortDay(day)}`}
              className={`w-full rounded border border-dashed border-stone-400 text-stone-600 opacity-0 group-hover:opacity-100 hover:border-beet hover:text-beet focus-visible:opacity-100 ${
                shifts.length > 0 ? 'text-xs leading-4' : 'h-11 text-lg'
              }`}
            >
              +
            </button>
          )}
        </div>
      </td>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-stone-300 bg-white">
      <table className="w-full min-w-[1000px] table-fixed border-collapse">
        <colgroup>
          <col className="w-42" />
          {days.map((day) => (
            <col key={day} />
          ))}
        </colgroup>
        <thead>
          <tr className="border-b border-stone-300 text-left">
            <th className="px-3 py-2 text-xs font-medium text-stone-600">
              {week.location.timeZone.replace('Europe/', '')} time
            </th>
            {days.map((day, index) => {
              const closure = week.closures.find((entry) => entry.day === day);
              return (
                <th
                  key={day}
                  className={`border-l border-stone-200 px-2 py-2 text-sm font-medium ${
                    day === today ? 'bg-beet text-white' : ''
                  }`}
                >
                  <span className="font-display font-bold">{WEEKDAYS[index]}</span>{' '}
                  {formatShortDay(day)}
                  {closure && (
                    <span className="block truncate text-xs font-normal" title={closure.reason}>
                      Closed, {closure.reason}
                    </span>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-200">
          <tr>
            <th scope="row" className="px-3 py-1.5 text-left align-top text-sm font-medium">
              Open shifts
              <span className="block text-xs font-normal text-stone-600">Nobody assigned yet</span>
            </th>
            {days.map((day) => cell(day, null, 'open'))}
          </tr>
          {week.people.map((person) => (
            <tr key={person.id}>
              <PersonCell person={person} link={week.canEdit} />
              {days.map((day) => {
                const elsewhere = person.elsewhere.filter((shift) => shift.day === day);
                return cell(
                  day,
                  person.id,
                  person.name,
                  elsewhere.length > 0 &&
                    elsewhere.map((shift) => (
                      <span
                        key={shift.id}
                        className="block rounded border border-stone-200 bg-stone-100 px-1.5 py-1 text-xs text-stone-600"
                      >
                        <span className="block tabular-nums">
                          {shift.from}–{shift.to}
                        </span>
                        {shift.place}
                      </span>
                    )),
                );
              })}
            </tr>
          ))}
        </tbody>
        {week.coverage && <CoverageRows coverage={week.coverage} />}
      </table>
    </div>
  );
}
