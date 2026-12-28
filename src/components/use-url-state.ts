'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback } from 'react';
import { type Day, mondayOf } from '@/lib/days';
import { useSession } from './session-context';

/** Week and location live in the URL, so a view can be bookmarked and survives a reload. */
export function useUrlState() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const { today, user, locations } = useSession();

  const asked = params.get('week') ?? '';
  const isDay = /^\d{4}-\d{2}-\d{2}$/.test(asked) && !Number.isNaN(Date.parse(asked));
  const week: Day = mondayOf(isDay ? asked : today);
  const place = params.get('location');
  const locationId = locations.some((location) => location.id === place)
    ? (place as string)
    : user.homeLocationId;

  const set = useCallback(
    (changes: Record<string, string>) => {
      const next = new URLSearchParams(params);
      for (const [key, value] of Object.entries(changes)) next.set(key, value);
      router.replace(`${pathname}?${next}`, { scroll: false });
    },
    [params, pathname, router],
  );
  return { week, locationId, set };
}
