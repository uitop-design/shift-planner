import { USER_COOKIE } from '@/lib/user-cookie';
import type { Db } from './trpc';

/**
 * The person picked in the switcher. A stand-in for a login: without a valid cookie the first
 * manager is used.
 */
export async function findUser(db: Db, cookieHeader: string | null) {
  const id = cookieHeader
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${USER_COOKIE}=`))
    ?.slice(USER_COOKIE.length + 1);
  const picked = id
    ? await db.employee.findUnique({ where: { id: decodeURIComponent(id) } })
    : null;
  return (
    picked ?? db.employee.findFirst({ where: { access: 'MANAGER' }, orderBy: { name: 'asc' } })
  );
}

export async function getSession(db: Db, cookieHeader: string | null) {
  const [user, people, locations] = await Promise.all([
    findUser(db, cookieHeader),
    db.employee.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true, access: true, home: { select: { name: true } } },
    }),
    db.location.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true, timeZone: true },
    }),
  ]);
  return {
    user: user && {
      id: user.id,
      name: user.name,
      isManager: user.access === 'MANAGER',
      homeLocationId: user.homeLocationId,
    },
    people: people.map(({ home, access, ...person }) => ({
      ...person,
      place: home.name,
      isManager: access === 'MANAGER',
    })),
    locations,
  };
}
export type Session = Awaited<ReturnType<typeof getSession>>;
