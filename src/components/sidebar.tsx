'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { formatDay, weekdayName, weekdayOf } from '@/lib/days';
import { useTRPC } from '@/lib/trpc';
import { USER_COOKIE } from '@/lib/user-cookie';
import { useSession } from './session-context';

const MANAGER_LINKS = [
  { href: '/', label: 'Overview' },
  { href: '/schedule', label: 'Schedule' },
  { href: '/requests', label: 'Requests' },
  { href: '/staffing', label: 'Staffing needs' },
  { href: '/people', label: 'People' },
];
const STAFF_LINKS = [
  { href: '/', label: 'My shifts' },
  { href: '/schedule', label: 'Team schedule' },
  { href: '/requests', label: 'Requests' },
];

function UserSwitcher() {
  const { user, people, locations } = useSession();
  function pick(id: string) {
    // biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API is not in every browser
    document.cookie = `${USER_COOKIE}=${encodeURIComponent(id)}; path=/; max-age=31536000; samesite=lax`;
    // A full load drops every cached answer that belongs to the previous person
    window.location.assign('/');
  }
  const groups = [
    { label: 'Managers', people: people.filter((person) => person.isManager) },
    ...locations.map((location) => ({
      label: location.name,
      people: people.filter((person) => !person.isManager && person.place === location.name),
    })),
  ];
  return (
    <label className="block text-xs text-stone-600">
      Signed in as
      <select
        value={user.id}
        onChange={(event) => pick(event.target.value)}
        className="mt-1 w-full rounded-md border border-stone-300 bg-white px-2 py-2 text-sm font-medium text-crust focus:outline-2 focus:outline-beet"
      >
        {groups.map((group) => (
          <optgroup key={group.label} label={group.label}>
            {group.people.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const trpc = useTRPC();
  const { user, today } = useSession();
  const waiting = useQuery(trpc.session.waiting.queryOptions());
  const links = user.isManager ? MANAGER_LINKS : STAFF_LINKS;
  return (
    <aside className="border-stone-300 bg-white md:w-52 md:shrink-0 md:border-r">
      <div className="flex flex-col md:sticky md:top-0 md:h-screen">
        <div className="awning" />
        <Link
          href="/"
          className="px-5 pt-3 font-display text-2xl font-bold tracking-tight text-beet"
        >
          Pennyloaf
        </Link>
        <p className="px-5 text-xs text-stone-600">Shift planner</p>
        <nav className="mt-5 flex flex-wrap gap-0.5 px-3 md:flex-col">
          {links.map((link) => {
            const active = link.href === '/' ? pathname === '/' : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? 'page' : undefined}
                className={`flex items-center justify-between rounded-md px-2.5 py-2 text-sm ${
                  active ? 'bg-beet font-semibold text-white' : 'hover:bg-beet-soft'
                }`}
              >
                {link.label}
                {link.href === '/requests' && !!waiting.data && (
                  <span
                    className={`ml-2 rounded-full px-1.5 text-xs font-semibold tabular-nums ${
                      active ? 'bg-white text-beet' : 'bg-beet text-white'
                    }`}
                  >
                    {waiting.data}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="space-y-3 px-5 py-5 md:mt-auto">
          <p className="text-xs text-stone-600">
            {weekdayName(weekdayOf(today))}, {formatDay(today)}
          </p>
          <UserSwitcher />
        </div>
      </div>
    </aside>
  );
}
