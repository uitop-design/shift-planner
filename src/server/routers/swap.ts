import { answerSwapInput, decideSwapInput, idInput, swapInput } from '@/lib/validation';
import { answerSwap, cancelSwap, decideSwap, listSwaps, requestSwap, swapOptions } from '../swaps';
import { managerProcedure, router, staffProcedure } from '../trpc';

export const swapRouter = router({
  list: staffProcedure.query(({ ctx }) => listSwaps(ctx)),
  options: staffProcedure.input(idInput).query(({ ctx, input }) => swapOptions(ctx, input.id)),
  request: staffProcedure.input(swapInput).mutation(({ ctx, input }) => requestSwap(ctx, input)),
  answer: staffProcedure
    .input(answerSwapInput)
    .mutation(({ ctx, input }) => answerSwap(ctx, input)),
  decide: managerProcedure
    .input(decideSwapInput)
    .mutation(({ ctx, input }) => decideSwap(ctx, input)),
  cancel: staffProcedure.input(idInput).mutation(({ ctx, input }) => cancelSwap(ctx, input.id)),
});
