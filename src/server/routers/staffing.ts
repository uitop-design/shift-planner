import { z } from 'zod';
import { closureInput, idInput, needInput } from '@/lib/validation';
import { addClosure, getStaffing, removeClosure, removeNeed, saveNeed } from '../staffing';
import { managerProcedure, router } from '../trpc';

export const staffingRouter = router({
  get: managerProcedure
    .input(z.object({ locationId: z.string() }))
    .query(({ ctx, input }) => getStaffing(ctx.prisma, input.locationId, ctx.today)),
  saveNeed: managerProcedure
    .input(needInput)
    .mutation(({ ctx, input }) => saveNeed(ctx.prisma, input)),
  removeNeed: managerProcedure
    .input(idInput)
    .mutation(({ ctx, input }) => removeNeed(ctx.prisma, input.id)),
  addClosure: managerProcedure
    .input(closureInput)
    .mutation(({ ctx, input }) => addClosure(ctx.prisma, input, ctx.today)),
  removeClosure: managerProcedure
    .input(idInput)
    .mutation(({ ctx, input }) => removeClosure(ctx.prisma, input.id)),
});
