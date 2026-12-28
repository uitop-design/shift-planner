'use client';

import { useQueryClient } from '@tanstack/react-query';
import { type FormEvent, type ReactNode, useCallback, useEffect, useRef } from 'react';
import { errorMessage } from '@/lib/errors';
import { Button } from './ui';

export const inputClass =
  'w-full rounded-md border border-stone-400 bg-white px-2.5 py-2 text-sm focus:border-beet focus:outline-2 focus:outline-beet/40';

export function Field({
  label,
  hint,
  wide = false,
  children,
}: {
  label: string;
  hint?: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the control is passed as children
    <label className={`block text-sm ${wide ? 'sm:col-span-2' : ''}`}>
      <span className="mb-1 block text-xs font-medium text-stone-600">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-stone-600">{hint}</span>}
    </label>
  );
}

/** Modal form on top of the native dialog element: focus trap and Escape come for free. */
export function FormDialog({
  title,
  submitLabel,
  pending = false,
  disabled = false,
  error,
  secondary,
  wide = false,
  onSubmit,
  onClose,
  children,
}: {
  title: string;
  /** Without a label the dialog only informs and has a single close button */
  submitLabel?: string;
  pending?: boolean;
  disabled?: boolean;
  error?: unknown;
  /** Extra button on the left, e.g. delete */
  secondary?: ReactNode;
  wide?: boolean;
  onSubmit?: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit?.();
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      className={`m-auto w-full rounded-xl bg-white text-crust shadow-2xl ${wide ? 'max-w-3xl' : 'max-w-xl'}`}
    >
      <form onSubmit={submit}>
        <h2 className="px-6 pt-5 text-xl font-bold">{title}</h2>
        <div className="grid gap-4 px-6 py-5 sm:grid-cols-2">{children}</div>
        {error ? (
          <p role="alert" className="mx-6 mb-4 rounded bg-red-50 px-3 py-2 text-sm text-red-800">
            {errorMessage(error)}
          </p>
        ) : null}
        <div className="flex justify-end gap-2 border-t border-stone-200 bg-stone-50 px-6 py-3">
          {secondary && <div className="mr-auto">{secondary}</div>}
          <Button onClick={onClose}>{submitLabel ? 'Cancel' : 'Close'}</Button>
          {submitLabel && (
            <Button type="submit" look="primary" disabled={pending || disabled}>
              {pending ? 'Saving…' : submitLabel}
            </Button>
          )}
        </div>
      </form>
    </dialog>
  );
}

/**
 * One change touches the schedule, people, requests and the overview at once, so after a save
 * every query is refreshed instead of listing the affected ones.
 */
export function useSaved(then?: () => void) {
  const queryClient = useQueryClient();
  return useCallback(async () => {
    await queryClient.invalidateQueries();
    then?.();
  }, [queryClient, then]);
}
