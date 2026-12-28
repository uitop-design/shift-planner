'use client';

import type { StaffRole } from '@prisma/client';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { DAY_MINUTES, parseMinutes } from '@/lib/clock-time';
import { WEEKDAYS } from '@/lib/days';
import { ROLE_LABELS, ROLES } from '@/lib/labels';
import { parseCents } from '@/lib/money';
import { type RouterOutputs, useTRPC } from '@/lib/trpc';
import { Field, FormDialog, inputClass, useSaved } from '../form';
import { useSession } from '../session-context';

export type Person = RouterOutputs['people']['get'];

export function EditPersonDialog({ person, onClose }: { person: Person; onClose: () => void }) {
  const trpc = useTRPC();
  const { locations } = useSession();
  const [homeLocationId, setHome] = useState(person.home.id);
  const [hours, setHours] = useState(String(person.contractMin / 60));
  const [rate, setRate] = useState((person.rateCents / 100).toFixed(2));
  const [roles, setRoles] = useState<StaffRole[]>(person.roles);
  const save = useMutation(trpc.people.update.mutationOptions({ onSuccess: useSaved(onClose) }));
  const rateCents = parseCents(rate);
  const contractMinutes = Math.round(Number(hours) * 60);

  return (
    <FormDialog
      title={`Edit ${person.name}`}
      submitLabel="Save"
      pending={save.isPending}
      disabled={rateCents === null || hours === '' || Number.isNaN(contractMinutes)}
      error={save.error}
      onSubmit={() => {
        if (rateCents === null) return;
        save.mutate({ id: person.id, homeLocationId, roles, contractMinutes, rateCents });
      }}
      onClose={onClose}
    >
      <Field label="Usual location" wide>
        <select
          value={homeLocationId}
          onChange={(event) => setHome(event.target.value)}
          className={inputClass}
        >
          {locations.map((location) => (
            <option key={location.id} value={location.id}>
              {location.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Contract, hours per week">
        <input
          type="number"
          required
          min={0}
          max={48}
          step={0.25}
          value={hours}
          onChange={(event) => setHours(event.target.value)}
          className={inputClass}
        />
      </Field>
      <Field label="Hourly rate, €" hint="A new rate applies to shifts from today on">
        <input
          required
          inputMode="decimal"
          value={rate}
          onChange={(event) => setRate(event.target.value)}
          className={inputClass}
        />
      </Field>
      <fieldset className="sm:col-span-2">
        <legend className="mb-1 text-xs font-medium text-stone-600">Trained as</legend>
        <div className="flex flex-wrap gap-4 text-sm">
          {ROLES.map((role) => (
            <label key={role} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={roles.includes(role)}
                onChange={(event) =>
                  setRoles(
                    event.target.checked ? [...roles, role] : roles.filter((r) => r !== role),
                  )
                }
                className="accent-beet"
              />
              {ROLE_LABELS[role]}
            </label>
          ))}
        </div>
      </fieldset>
    </FormDialog>
  );
}

export function UnavailabilityDialog({
  employeeId,
  onClose,
}: {
  employeeId: string;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const [weekday, setWeekday] = useState(1);
  const [from, setFrom] = useState('00:00');
  const [to, setTo] = useState('00:00');
  const [reason, setReason] = useState('');
  const add = useMutation(
    trpc.people.addUnavailability.mutationOptions({ onSuccess: useSaved(onClose) }),
  );
  const startMin = parseMinutes(from);
  const endMin = parseMinutes(to);

  return (
    <FormDialog
      title="Hours that do not work"
      submitLabel="Save"
      pending={add.isPending}
      disabled={startMin === null || endMin === null}
      error={add.error}
      onSubmit={() => {
        if (startMin === null || endMin === null) return;
        // Midnight as the end means the end of the day
        add.mutate({ employeeId, weekday, startMin, endMin: endMin || DAY_MINUTES, reason });
      }}
      onClose={onClose}
    >
      <Field label="Every">
        <select
          value={weekday}
          onChange={(event) => setWeekday(Number(event.target.value))}
          className={inputClass}
        >
          {WEEKDAYS.map((label, index) => (
            <option key={label} value={index + 1}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Reason">
        <input
          value={reason}
          maxLength={80}
          placeholder="Lectures, childcare…"
          onChange={(event) => setReason(event.target.value)}
          className={inputClass}
        />
      </Field>
      <Field label="From">
        <input
          type="time"
          required
          value={from}
          onChange={(event) => setFrom(event.target.value)}
          className={inputClass}
        />
      </Field>
      <Field label="Until" hint="00:00 is the end of the day">
        <input
          type="time"
          required
          value={to}
          onChange={(event) => setTo(event.target.value)}
          className={inputClass}
        />
      </Field>
    </FormDialog>
  );
}
