import { isManager, router, staffProcedure } from '../trpc';

export const sessionRouter = router({
  /** Requests that wait for the current user, shown as a badge in the navigation. */
  waiting: staffProcedure.query(async ({ ctx }) => {
    const { prisma, user } = ctx;
    const asked = prisma.swapRequest.count({ where: { status: 'ASKED', colleagueId: user.id } });
    if (!isManager(user)) return asked;
    const counts = await Promise.all([
      asked,
      prisma.swapRequest.count({
        where: { status: 'AGREED', requesterId: { not: user.id }, colleagueId: { not: user.id } },
      }),
      prisma.timeOff.count({ where: { status: 'PENDING', employeeId: { not: user.id } } }),
    ]);
    return counts.reduce((sum, count) => sum + count, 0);
  }),
});
