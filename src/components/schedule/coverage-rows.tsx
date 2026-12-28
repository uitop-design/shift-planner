import { formatHours, formatRange } from '@/lib/clock-time';
import type { DayCoverage, RoleCoverage } from '@/lib/coverage';
import { RoleName } from '../ui';

function CoverageCell({ day }: { day: DayCoverage }) {
  if (day.closed) return <span className="text-stone-500">Closed</span>;
  if (day.neededMin === 0 && day.surplus.length === 0) {
    return <span className="text-stone-500">No need</span>;
  }
  return (
    <span className="block space-y-0.5">
      {day.gaps.length === 0 && (
        <span className="block text-emerald-800">✓ {formatHours(day.neededMin)}</span>
      )}
      {day.gaps.map((gap) => (
        <span
          key={`gap-${gap.startMin}`}
          className="block rounded bg-red-100 px-1 font-medium text-red-800 tabular-nums"
        >
          −{gap.people} {formatRange(gap.startMin, gap.endMin)}
        </span>
      ))}
      {day.surplus.map((extra) => (
        <span
          key={`extra-${extra.startMin}`}
          className="block rounded bg-sky-100 px-1 text-sky-900 tabular-nums"
        >
          +{extra.people} {formatRange(extra.startMin, extra.endMin)}
        </span>
      ))}
    </span>
  );
}

/** Staffing needs against the plan, below the people of the grid. */
export function CoverageRows({ coverage }: { coverage: RoleCoverage[] }) {
  const roles = coverage.filter(({ days }) =>
    days.some((day) => day.neededMin > 0 || day.surplus.length > 0),
  );
  return (
    <tbody className="border-t-2 border-crust text-xs">
      {roles.map(({ role, days }) => (
        <tr key={role} className="border-t border-stone-200 first:border-t-0">
          <th scope="row" className="px-3 py-1.5 text-left font-medium">
            <RoleName role={role} />
          </th>
          {days.map((day) => (
            <td key={day.day} className="border-l border-stone-200 px-1.5 py-1.5 align-top">
              <CoverageCell day={day} />
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  );
}
