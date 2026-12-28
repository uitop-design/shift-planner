'use client';

import type { StaffRole } from '@prisma/client';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { endAfter, formatHours, formatMinutes, parseMinutes } from '@/lib/clock-time';
import { type Day, formatWeekday, weekDays } from '@/lib/days';
import { ROLE_LABELS, ROLES } from '@/lib/labels';
import { type RouterOutputs, useTRPC } from '@/lib/trpc';
import { Field, FormDialog, inputClass, useSaved } from '../form';
import { Button, IssueList } from '../ui';
import type { WeekShift } from './shift-card';

type Candidate = RouterOutputs['shift']['candidates']['people'][number];

function CandidateRow({
  person,
  paidMin,
  checked,
  onPick,
}: {
  person: Candidate;
  paidMin: number;
  checked: boolean;
  onPick: () => void;
}) {
  const [first] = person.issues;
  const blocked = person.issues.some((issue) => issue.blocking);
  return (
    <label
      className={`flex flex-wrap items-baseline gap-x-2.5 px-3 py-1.5 has-focus-visible:bg-beet-soft ${
        blocked ? 'text-stone-500' : 'cursor-pointer hover:bg-stone-50'
      } ${checked ? 'bg-beet-soft' : ''}`}
    >
      <input
        type="radio"
        name="person"
        checked={checked}
        disabled={blocked && !checked}
        onChange={onPick}
        className="accent-beet"
      />
      <span className="w-40 shrink-0 font-medium">{person.name}</span>
      <span className="w-24 shrink-0 text-xs tabular-nums">
        {Number(((person.otherMin + paidMin) / 60).toFixed(2))} of {formatHours(person.contractMin)}
      </span>
      <span
        className={`max-sm:w-full max-sm:pl-6 text-xs ${blocked ? '' : first ? 'text-amber-800' : person.isHome ? 'text-emerald-800' : 'text-stone-600'}`}
      >
        {first ? first.message : person.isHome ? 'Fits' : `Fits, usually at ${person.place}`}
        {person.issues.length > 1 && ` and ${person.issues.length - 1} more`}
      </span>
    </label>
  );
}

export type ShiftDraft = {
  day: Day;
  employeeId: string | null;
  shift: WeekShift | null;
  /** Role to start with when a shift is added for somebody */
  role?: StaffRole;
};

/** Creates or edits a shift. The list of people is ranked again with every change of the hours. */
export function ShiftDialog({
  locationId,
  weekStart,
  draft,
  onClose,
}: {
  locationId: string;
  weekStart: Day;
  draft: ShiftDraft;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const { shift } = draft;
  const [day, setDay] = useState(draft.day);
  const [role, setRole] = useState<StaffRole>(shift?.role ?? draft.role ?? 'COUNTER');
  const [start, setStart] = useState(formatMinutes(shift?.startMin ?? 420));
  const [end, setEnd] = useState(formatMinutes(shift?.endMin ?? 900));
  const [breakText, setBreakText] = useState(String(shift?.breakMin ?? 30));
  const [note, setNote] = useState(shift?.note ?? '');
  const [employeeId, setEmployeeId] = useState(draft.employeeId);
  const [removing, setRemoving] = useState(false);

  const startMin = parseMinutes(start);
  const endMin = parseMinutes(end);
  const breakMin = /^\d{1,3}$/.test(breakText) ? Number(breakText) : null;
  const times =
    startMin !== null && endMin !== null && breakMin !== null
      ? { startMin, endMin: endAfter(startMin, endMin), breakMin }
      : null;
  const wallMin = times ? times.endMin - times.startMin - times.breakMin : 0;

  const candidates = useQuery(
    trpc.shift.candidates.queryOptions(
      {
        locationId,
        shiftId: shift?.id ?? null,
        day,
        role,
        ...(times ?? { startMin: 0, endMin: 1, breakMin: 0 }),
      },
      { enabled: wallMin > 0, placeholderData: keepPreviousData, staleTime: 0 },
    ),
  );
  const paidMin = candidates.data?.paidMin ?? wallMin;
  const person = candidates.data?.people.find((entry) => entry.id === employeeId);
  const issues = (employeeId ? person?.issues : candidates.data?.openIssues) ?? [];
  const blocked = issues.some((issue) => issue.blocking);

  const saved = useSaved(onClose);
  // After a refusal the plan has probably changed, so the list is loaded again
  const refresh = () => candidates.refetch();
  const create = useMutation(
    trpc.shift.create.mutationOptions({ onSuccess: saved, onError: refresh }),
  );
  const update = useMutation(
    trpc.shift.update.mutationOptions({ onSuccess: saved, onError: refresh }),
  );
  const remove = useMutation(trpc.shift.remove.mutationOptions({ onSuccess: saved }));

  function submit() {
    if (!times) return;
    const fields = {
      day,
      role,
      ...times,
      note,
      employeeId,
      accepted: issues.filter((issue) => !issue.blocking).map((issue) => issue.code),
    };
    if (shift) update.mutate({ ...fields, id: shift.id });
    else create.mutate({ ...fields, locationId });
  }

  return (
    <FormDialog
      wide
      title={shift ? 'Edit shift' : 'New shift'}
      submitLabel={issues.length > 0 && !blocked ? 'Save with warnings' : 'Save shift'}
      pending={create.isPending || update.isPending}
      disabled={blocked || times === null || candidates.isFetching}
      error={create.error ?? update.error ?? remove.error ?? candidates.error}
      secondary={
        shift &&
        (removing ? (
          <Button
            look="danger"
            disabled={remove.isPending}
            onClick={() => remove.mutate({ id: shift.id })}
          >
            Really delete it
          </Button>
        ) : (
          <Button look="danger" onClick={() => setRemoving(true)}>
            Delete
          </Button>
        ))
      }
      onSubmit={submit}
      onClose={onClose}
    >
      <Field label="Day">
        <select value={day} onChange={(event) => setDay(event.target.value)} className={inputClass}>
          {weekDays(weekStart).map((entry) => (
            <option key={entry} value={entry}>
              {formatWeekday(entry)}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Role">
        <select
          value={role}
          onChange={(event) => setRole(event.target.value as StaffRole)}
          className={inputClass}
        >
          {ROLES.map((entry) => (
            <option key={entry} value={entry}>
              {ROLE_LABELS[entry]}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid grid-cols-3 gap-4 sm:col-span-2">
        <Field label="Start">
          <input
            type="time"
            required
            value={start}
            onChange={(event) => setStart(event.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="End" hint={times && times.endMin > 1440 ? 'Ends on the next day' : undefined}>
          <input
            type="time"
            required
            value={end}
            onChange={(event) => setEnd(event.target.value)}
            className={inputClass}
          />
        </Field>
        <Field
          label="Break, minutes"
          hint={wallMin > 0 && paidMin > 0 ? `${formatHours(paidMin)} paid` : undefined}
        >
          <input
            type="number"
            required
            min={0}
            max={120}
            step={5}
            value={breakText}
            onChange={(event) => setBreakText(event.target.value)}
            className={inputClass}
          />
        </Field>
      </div>
      <fieldset className="min-w-0 sm:col-span-2">
        <legend className="mb-1 text-xs font-medium text-stone-600">Who works it</legend>
        <div className="max-h-56 divide-y divide-stone-200 overflow-y-auto rounded-md border border-stone-400 text-sm">
          <label
            className={`flex cursor-pointer items-baseline gap-2.5 px-3 py-1.5 hover:bg-stone-50 ${employeeId === null ? 'bg-beet-soft' : ''}`}
          >
            <input
              type="radio"
              name="person"
              checked={employeeId === null}
              onChange={() => setEmployeeId(null)}
              className="accent-beet"
            />
            <span className="font-medium">Leave it open</span>
          </label>
          {candidates.data?.people.map((entry) => (
            <CandidateRow
              key={entry.id}
              person={entry}
              paidMin={paidMin}
              checked={employeeId === entry.id}
              onPick={() => setEmployeeId(entry.id)}
            />
          ))}
        </div>
      </fieldset>
      {issues.length > 0 && (
        <div className="sm:col-span-2" aria-live="polite">
          <IssueList issues={issues} />
        </div>
      )}
      <Field label="Note" wide>
        <input
          value={note}
          maxLength={300}
          placeholder="Cake pickups, stocktaking…"
          onChange={(event) => setNote(event.target.value)}
          className={inputClass}
        />
      </Field>
    </FormDialog>
  );
}
