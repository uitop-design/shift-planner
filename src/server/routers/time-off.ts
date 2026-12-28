import { decideTimeOffInput, idInput, timeOffInput } from '@/lib/validation';
import { cancelTimeOff, decideTimeOff, listTimeOff, requestTimeOff } from '../time-off';
import { managerProcedure, router, staffProcedure } from '../trpc';

export const timeOffRouter = router({
  list: staffProcedure.query(({ ctx }) => listTimeOff(ctx)),
  request: staffProcedure
    .input(timeOffInput)
    .mutation(({ ctx, input }) => requestTimeOff(ctx, input)),
  decide: managerProcedure
    .input(decideTimeOffInput)
    .mutation(({ ctx, input }) => decideTimeOff(ctx, input)),
  cancel: staffProcedure.input(idInput).mutation(({ ctx, input }) => cancelTimeOff(ctx, input.id)),
});
