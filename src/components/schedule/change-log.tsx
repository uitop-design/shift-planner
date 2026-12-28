import { formatInstant } from '@/lib/clock-time';
import { pluralize } from '@/lib/labels';
import { Empty, Panel } from '../ui';
import type { Week } from './shift-card';

/** What happened to a week since it was published, newest first. */
export function ChangeLog({ week }: { week: Week }) {
  const changes = week.changes.filter((change) => change.type !== 'PUBLISHED').length;
  return (
    <Panel
      title="Changes after publishing"
      aside={changes > 0 && pluralize(changes, 'change')}
      className="mt-6"
    >
      {week.changes.length === 0 ? (
        <Empty>Nothing has been changed.</Empty>
      ) : (
        <ol className="divide-y divide-stone-200 text-sm">
          {week.changes.map((change) => (
            <li key={change.id} className="flex flex-wrap gap-x-4 px-4 py-2.5">
              <span className="w-28 shrink-0 text-xs leading-5 text-stone-600 tabular-nums">
                {formatInstant(change.createdAt, week.location.timeZone)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="font-medium">{change.summary}</span>
                {change.detail && (
                  <span className="block text-xs text-stone-600">{change.detail}</span>
                )}
              </span>
              <span className="text-xs leading-5 text-stone-600">{change.actor}</span>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
