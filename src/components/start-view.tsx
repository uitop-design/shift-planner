'use client';

import { PersonView } from './people/person-view';
import { OverviewView } from './reports/overview-view';
import { useSession } from './session-context';

/** Managers start with the overview, everybody else with their own shifts. */
export function StartView() {
  const { user } = useSession();
  return user.isManager ? <OverviewView /> : <PersonView id={user.id} />;
}
