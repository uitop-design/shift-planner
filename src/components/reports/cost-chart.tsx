'use client';

import { useState } from 'react';
import { addDays, type Day, formatDayRange, formatShortDay } from '@/lib/days';
import { formatCents, formatEuros } from '@/lib/money';
import type { RouterOutputs } from '@/lib/trpc';

type Trend = RouterOutputs['report']['overview']['trend'];
type Place = { id: string; name: string };

const W = 720;
const H = 260;
const PAD = { left: 60, right: 8, top: 24, bottom: 30 };
const BAR = 44;
const GAP = 2;
const FILLS = ['fill-beet', 'fill-baker', 'fill-barista'];
const SWATCHES = ['bg-beet', 'bg-baker', 'bg-barista'];

/** Smallest of 1, 2, 2.5 or 5 times a power of ten that needs at most four grid lines. */
function niceStep(max: number): number {
  const power = 10 ** Math.floor(Math.log10(max / 4));
  return power * ([1, 2, 2.5, 5, 10].find((factor) => factor * power * 4 >= max) ?? 10);
}

/** Labour cost per week, stacked by location. Hover or focus a week for the exact amounts. */
export function CostChart({
  trend,
  places,
  selected,
  onPick,
}: {
  trend: Trend;
  places: Place[];
  selected: Day;
  onPick: (week: Day) => void;
}) {
  const [active, setActive] = useState<Day | null>(null);
  const sums = trend.map((week) => week.costs.reduce((sum, cost) => sum + cost.costCents, 0));
  const max = Math.max(...sums, 100);
  const step = niceStep(max);
  const top = step * Math.ceil(max / step);
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const y = (cents: number) => PAD.top + (1 - cents / top) * (H - PAD.top - PAD.bottom);
  const slot = (W - PAD.left - PAD.right) / trend.length;
  const shown = trend.find((week) => week.weekStart === (active ?? selected));

  return (
    <div className="p-4">
      <div className="mb-2 flex min-h-10 flex-wrap items-baseline gap-x-5 gap-y-1 text-sm">
        {shown && (
          <span className="text-xs text-stone-600">
            {formatDayRange(shown.weekStart, addDays(shown.weekStart, 6))}
          </span>
        )}
        {places.map((place, index) => (
          <span key={place.id} className="inline-flex items-baseline gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-sm ${SWATCHES[index % SWATCHES.length]}`} />
            {place.name}
            <span className="font-medium tabular-nums">
              {formatCents(shown?.costs.find((c) => c.locationId === place.id)?.costCents ?? 0)}
            </span>
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
        <title>Labour cost per week and location</title>
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(tick)}
              y2={y(tick)}
              className={tick === 0 ? 'stroke-stone-400' : 'stroke-stone-200'}
            />
            <text
              x={PAD.left - 8}
              y={y(tick) + 4}
              textAnchor="end"
              className="fill-stone-600 text-[12px]"
            >
              {formatEuros(tick)}
            </text>
          </g>
        ))}
        {trend.map((week, i) => {
          const x = PAD.left + slot * i + (slot - BAR) / 2;
          const sum = sums[i] ?? 0;
          const on = week.weekStart === (active ?? selected);
          let below = 0;
          return (
            // biome-ignore lint/a11y/useSemanticElements: a button element cannot be used in SVG
            <g
              key={week.weekStart}
              role="button"
              tabIndex={0}
              aria-label={`Week of ${formatShortDay(week.weekStart)}, ${formatCents(sum)}`}
              onMouseEnter={() => setActive(week.weekStart)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(week.weekStart)}
              onBlur={() => setActive(null)}
              onClick={() => onPick(week.weekStart)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') onPick(week.weekStart);
              }}
              className="cursor-pointer outline-none"
            >
              <rect
                x={PAD.left + slot * i}
                y={PAD.top - 18}
                width={slot}
                height={H - PAD.top + 18}
                className={on ? 'fill-beet-soft/70' : 'fill-transparent'}
              />
              {places.map((place, index) => {
                const cents = week.costs.find((c) => c.locationId === place.id)?.costCents ?? 0;
                const height = Math.max(0, y(below) - y(below + cents) - GAP);
                const bar = (
                  <rect
                    key={place.id}
                    x={x}
                    y={y(below + cents)}
                    width={BAR}
                    height={height}
                    rx={2}
                    className={FILLS[index % FILLS.length]}
                  />
                );
                below += cents;
                return bar;
              })}
              {on && sum > 0 && (
                <text
                  x={x + BAR / 2}
                  y={y(sum) - 7}
                  textAnchor="middle"
                  className="fill-crust text-[13px] font-semibold"
                >
                  {formatEuros(sum)}
                </text>
              )}
              <text
                x={x + BAR / 2}
                y={H - 9}
                textAnchor="middle"
                className={`text-[12px] ${on ? 'fill-crust font-semibold' : 'fill-stone-600'}`}
              >
                {formatShortDay(week.weekStart)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
