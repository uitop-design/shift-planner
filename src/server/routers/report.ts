import { overviewInput } from '@/lib/validation';
import { getOverview } from '../reports';
import { managerProcedure, router } from '../trpc';

export const reportRouter = router({
  overview: managerProcedure
    .input(overviewInput)
    .query(({ ctx, input }) => getOverview(ctx, input.weekStart)),
});
