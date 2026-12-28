import { weekInput } from '@/lib/validation';
import { router, staffProcedure } from '../trpc';
import { getWeek } from '../week-view';

export const scheduleRouter = router({
  week: staffProcedure
    .input(weekInput)
    .query(({ ctx, input }) => getWeek(ctx, input.locationId, input.weekStart)),
});
