'use client';

import type { TimeOffType } from '@prisma/client';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { TIME_OFF_LABELS } from '@/lib/labels';
import { useTRPC } from '@/lib/trpc';
import { Field, FormDialog, inputClass, useSaved } from '../form';
import { useSession } from '../session-context';
import { Loading } from '../ui';

export function TimeOffDialog({ onClose }: { onClose: () => void }) {
  const trpc = useTRPC();
  const { today } = useSession();
  const [type, setType] = useState<TimeOffType>('VACATION');
  const [firstDay, setFirstDay] = useState('');
  const [lastDay, setLastDay] = useState('');
  const [note, setNote] = useState('');
  const send = useMutation(trpc.timeOff.request.mutationOptions({ onSuccess: useSaved(onClose) }));
  return (
    <FormDialog
      title="Ask for time off"
      submitLabel="Send request"
      pending={send.isPending}
      error={send.error}
      onSubmit={() => send.mutate({ type, firstDay, lastDay, note })}
      onClose={onClose}
    >
      <Field label="Kind" wide>
        <select
          value={type}
          onChange={(event) => setType(event.target.value as TimeOffType)}
          className={inputClass}
        >
          {Object.entries(TIME_OFF_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="First day">
        <input
          type="date"
          required
          min={today}
          value={firstDay}
          onChange={(event) => {
            setFirstDay(event.target.value);
            if (lastDay < event.target.value) setLastDay(event.target.value);
          }}
          className={inputClass}
        />
      </Field>
      <Field label="Last day">
        <input
          type="date"
          required
          min={firstDay || today}
          value={lastDay}
          onChange={(event) => setLastDay(event.target.value)}
          className={inputClass}
        />
      </Field>
      <Field label="Note" wide>
        <input
          value={note}
          maxLength={300}
          onChange={(event) => setNote(event.target.value)}
          className={inputClass}
        />
      </Field>
    </FormDialog>
  );
}

/** Give a shift away or swap it. Only people who may work it under the rules are offered. */
export function SwapDialog({ shiftId, onClose }: { shiftId: string; onClose: () => void }) {
  const trpc = useTRPC();
  const options = useQuery(trpc.swap.options.queryOptions({ id: shiftId }));
  const [colleagueId, setColleagueId] = useState('');
  const [wantedShiftId, setWantedShiftId] = useState('');
  const [note, setNote] = useState('');
  const send = useMutation(trpc.swap.request.mutationOptions({ onSuccess: useSaved(onClose) }));
  const colleague = options.data?.colleagues.find((person) => person.id === colleagueId);

  return (
    <FormDialog
      title="Give away or swap a shift"
      submitLabel="Ask colleague"
      pending={send.isPending}
      disabled={!options.data}
      error={send.error ?? options.error}
      onSubmit={() =>
        send.mutate({ shiftId, colleagueId, wantedShiftId: wantedShiftId || null, note })
      }
      onClose={onClose}
    >
      {options.isPending && <Loading />}
      {options.data && (
        <>
          <p className="text-sm sm:col-span-2">
            <span className="font-medium">{options.data.shift}</span>
            <span className="block text-stone-600">
              Your colleague has to agree, then a manager decides.
            </span>
          </p>
          <Field label="Colleague" wide>
            <select
              required
              value={colleagueId}
              onChange={(event) => {
                setColleagueId(event.target.value);
                setWantedShiftId('');
              }}
              className={inputClass}
            >
              <option value="">Choose…</option>
              {options.data.colleagues.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name} ({person.place}){person.canTake ? '' : ', swap only'}
                </option>
              ))}
            </select>
          </Field>
          {colleague && (
            <Field label="In exchange for" wide>
              <select
                required={!colleague.canTake}
                value={wantedShiftId}
                onChange={(event) => setWantedShiftId(event.target.value)}
                className={inputClass}
              >
                <option value="">
                  {colleague.canTake ? 'Nothing, just hand it over' : 'Choose a shift…'}
                </option>
                {colleague.swaps.map((shift) => (
                  <option key={shift.id} value={shift.id}>
                    {shift.text}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Note" wide>
            <input
              value={note}
              maxLength={300}
              onChange={(event) => setNote(event.target.value)}
              className={inputClass}
            />
          </Field>
        </>
      )}
    </FormDialog>
  );
}
