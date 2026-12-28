'use client';

import type { StaffRole } from '@prisma/client';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { endAfter, formatMinutes, parseMinutes } from '@/lib/clock-time';
import { WEEKDAYS, weekdayName } from '@/lib/days';
import { ROLE_LABELS, ROLES } from '@/lib/labels';
import { type RouterOutputs, useTRPC } from '@/lib/trpc';
import { Field, FormDialog, inputClass, useSaved } from '../form';
import { useSession } from '../session-context';
import { Button } from '../ui';

type Need = RouterOutputs['staffing']['get']['needs'][number];

export type NeedDraft = { role: StaffRole; weekday: number; need: Need | null };

export function NeedDialog({
  locationId,
  draft,
  onClose,
}: {
  locationId: string;
  draft: NeedDraft;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const { need } = draft;
  const [role, setRole] = useState(draft.role);
  const [weekdays, setWeekdays] = useState([draft.weekday]);
  const [start, setStart] = useState(formatMinutes(need?.startMin ?? 420));
  const [end, setEnd] = useState(formatMinutes(need?.endMin ?? 900));
  const [count, setCount] = useState(String(need?.count ?? 1));
  const saved = useSaved(onClose);
  const save = useMutation(trpc.staffing.saveNeed.mutationOptions({ onSuccess: saved }));
  const remove = useMutation(trpc.staffing.removeNeed.mutationOptions({ onSuccess: saved }));
  const startMin = parseMinutes(start);
  const endMin = parseMinutes(end);

  return (
    <FormDialog
      title={need ? `Change need on ${weekdayName(draft.weekday)}` : 'Add a staffing need'}
      submitLabel="Save"
      pending={save.isPending}
      disabled={startMin === null || endMin === null || weekdays.length === 0}
      error={save.error ?? remove.error}
      secondary={
        need && (
          <Button
            look="danger"
            disabled={remove.isPending}
            onClick={() => remove.mutate({ id: need.id })}
          >
            Remove
          </Button>
        )
      }
      onSubmit={() => {
        if (startMin === null || endMin === null) return;
        save.mutate({
          id: need?.id ?? null,
          locationId,
          role,
          weekdays,
          startMin,
          endMin: endAfter(startMin, endMin),
          count: Number(count),
        });
      }}
      onClose={onClose}
    >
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
      <Field label="People">
        <input
          type="number"
          required
          min={1}
          max={20}
          value={count}
          onChange={(event) => setCount(event.target.value)}
          className={inputClass}
        />
      </Field>
      <Field label="From">
        <input
          type="time"
          required
          value={start}
          onChange={(event) => setStart(event.target.value)}
          className={inputClass}
        />
      </Field>
      <Field
        label="Until"
        hint={
          startMin !== null && endMin !== null && endMin <= startMin
            ? 'Ends on the next day'
            : undefined
        }
      >
        <input
          type="time"
          required
          value={end}
          onChange={(event) => setEnd(event.target.value)}
          className={inputClass}
        />
      </Field>
      {!need && (
        <fieldset className="sm:col-span-2">
          <legend className="mb-1 text-xs font-medium text-stone-600">On these weekdays</legend>
          <div className="flex gap-1.5">
            {WEEKDAYS.map((label, index) => {
              const weekday = index + 1;
              return (
                <label
                  key={label}
                  className="flex-1 cursor-pointer rounded-md border border-stone-400 py-1.5 text-center text-sm has-checked:border-beet has-checked:bg-beet has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-beet"
                >
                  <input
                    type="checkbox"
                    checked={weekdays.includes(weekday)}
                    onChange={(event) =>
                      setWeekdays(
                        event.target.checked
                          ? [...weekdays, weekday]
                          : weekdays.filter((entry) => entry !== weekday),
                      )
                    }
                    className="sr-only"
                  />
                  {label}
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
    </FormDialog>
  );
}

export function ClosureDialog({
  locationId,
  onClose,
}: {
  locationId: string;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const { today } = useSession();
  const [day, setDay] = useState('');
  const [reason, setReason] = useState('');
  const add = useMutation(
    trpc.staffing.addClosure.mutationOptions({ onSuccess: useSaved(onClose) }),
  );
  return (
    <FormDialog
      title="Mark a day as closed"
      submitLabel="Save"
      pending={add.isPending}
      error={add.error}
      onSubmit={() => add.mutate({ locationId, day, reason })}
      onClose={onClose}
    >
      <Field label="Day">
        <input
          type="date"
          required
          min={today}
          value={day}
          onChange={(event) => setDay(event.target.value)}
          className={inputClass}
        />
      </Field>
      <Field label="Reason">
        <input
          required
          maxLength={80}
          value={reason}
          placeholder="Public holiday"
          onChange={(event) => setReason(event.target.value)}
          className={inputClass}
        />
      </Field>
    </FormDialog>
  );
}
