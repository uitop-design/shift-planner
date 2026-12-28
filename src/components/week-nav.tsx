'use client';

import { addDays, type Day, formatDayRange, mondayOf, weekNumber } from '@/lib/days';
import { useSession } from './session-context';
import { Button } from './ui';

export function WeekNav({ week, onChange }: { week: Day; onChange: (week: Day) => void }) {
  const current = mondayOf(useSession().today);
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center rounded-md border border-stone-300 bg-white">
        <button
          type="button"
          aria-label="Previous week"
          onClick={() => onChange(addDays(week, -7))}
          className="px-3 py-2 text-sm hover:text-beet"
        >
          ←
        </button>
        <span className="min-w-52 text-center text-sm">
          <span className="font-semibold">Week {weekNumber(week)}</span>{' '}
          <span className="text-stone-600">{formatDayRange(week, addDays(week, 6))}</span>
        </span>
        <button
          type="button"
          aria-label="Next week"
          onClick={() => onChange(addDays(week, 7))}
          className="px-3 py-2 text-sm hover:text-beet"
        >
          →
        </button>
      </div>
      {week !== current && <Button onClick={() => onChange(current)}>This week</Button>}
    </div>
  );
}
