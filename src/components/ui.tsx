import type { StaffRole } from '@prisma/client';
import Link from 'next/link';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { errorMessage } from '@/lib/errors';
import { ROLE_LABELS } from '@/lib/labels';
import type { Issue } from '@/lib/rules';

export function PageTitle({
  title,
  children,
  actions,
}: {
  title: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        {children && <div className="mt-1 max-w-2xl text-sm text-stone-600">{children}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({
  title,
  aside,
  children,
  className = '',
}: {
  title?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-lg border border-stone-300 bg-white ${className}`}>
      {title && (
        <div className="flex items-center justify-between gap-4 border-b border-stone-200 px-4 py-2.5">
          <h2 className="font-bold">{title}</h2>
          {aside && <div className="text-xs text-stone-600">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export const ROLE_COLORS: Record<StaffRole, { bg: string; fill: string }> = {
  LEAD: { bg: 'bg-lead', fill: 'fill-lead' },
  BAKER: { bg: 'bg-baker', fill: 'fill-baker' },
  BARISTA: { bg: 'bg-barista', fill: 'fill-barista' },
  COUNTER: { bg: 'bg-counter', fill: 'fill-counter' },
};

export function RoleName({ role }: { role: StaffRole }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span className={`h-3 w-1 rounded-full ${ROLE_COLORS[role].bg}`} />
      {ROLE_LABELS[role]}
    </span>
  );
}

export function Flag({
  tone,
  children,
}: {
  tone: 'red' | 'amber' | 'green' | 'grey' | 'beet';
  children: ReactNode;
}) {
  const tones = {
    red: 'bg-red-100 text-red-800',
    amber: 'bg-amber-100 text-amber-900',
    green: 'bg-emerald-100 text-emerald-900',
    grey: 'bg-stone-200 text-stone-700',
    beet: 'bg-beet-soft text-beet-dark',
  };
  return (
    <span
      className={`inline-block rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

const BUTTONS = {
  primary: 'border border-beet bg-beet text-white hover:bg-beet-dark',
  plain: 'border border-stone-300 bg-white hover:border-crust',
  danger: 'border border-red-300 bg-white text-red-700 hover:border-red-700',
};

export function Button({
  look = 'plain',
  small = false,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { look?: keyof typeof BUTTONS; small?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={`rounded-md font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-beet disabled:cursor-not-allowed disabled:opacity-50 ${
        small ? 'px-2 py-1 text-xs' : 'px-3.5 py-2 text-sm'
      } ${BUTTONS[look]} ${className}`}
    />
  );
}

export function IssueList({ issues }: { issues: Issue[] }) {
  return (
    <ul className="space-y-1 text-sm">
      {issues.map((issue) => (
        <li
          key={issue.code + issue.message}
          className={`flex gap-2 rounded px-2.5 py-1.5 ${
            issue.blocking ? 'bg-red-50 text-red-900' : 'bg-amber-50 text-amber-950'
          }`}
        >
          <span className="shrink-0 font-semibold">{issue.blocking ? 'Blocked' : 'Warning'}</span>
          {issue.message}
        </li>
      ))}
    </ul>
  );
}

export function PersonLink({ id, name }: { id: string; name: string }) {
  return (
    <Link href={`/people/${id}`} className="font-medium hover:text-beet hover:underline">
      {name}
    </Link>
  );
}

export function Loading() {
  return <p className="py-16 text-center text-sm text-stone-600">Loading…</p>;
}

export function LoadError({ error }: { error: unknown }) {
  return (
    <p className="rounded-lg border border-red-300 bg-red-50 px-4 py-8 text-center text-sm text-red-800">
      {errorMessage(error)}
    </p>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-4 py-8 text-center text-sm text-stone-600">{children}</p>;
}

export const table = {
  root: 'w-full text-left text-sm',
  head: 'border-b border-stone-200 text-xs text-stone-600 [&_th]:px-4 [&_th]:py-2 [&_th]:font-medium',
  body: 'divide-y divide-stone-200 [&_td]:px-4 [&_td]:py-2.5',
};
