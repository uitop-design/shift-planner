import { copyInput, weekInput } from '@/lib/validation';
import { managerProcedure, router, staffProcedure } from '../trpc';
import { getWeek } from '../week-view';
import { copyPreviousWeek, publishWeek } from '../weeks';

export const scheduleRouter = router({
  week: staffProcedure
    .input(weekInput)
    .query(({ ctx, input }) => getWeek(ctx, input.locationId, input.weekStart)),
  publish: managerProcedure
    .input(weekInput)
    .mutation(({ ctx, input }) => publishWeek(ctx.prisma, input.locationId, input.weekStart, ctx)),
  copyPrevious: managerProcedure
    .input(copyInput)
    .mutation(({ ctx, input }) => copyPreviousWeek(ctx.prisma, input)),
});
