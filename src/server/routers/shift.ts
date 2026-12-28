import {
  candidatesInput,
  createShiftInput,
  idInput,
  moveShiftInput,
  updateShiftInput,
} from '@/lib/validation';
import { createShift, listCandidates, moveShift, removeShift, updateShift } from '../shifts';
import { managerProcedure, router } from '../trpc';

export const shiftRouter = router({
  candidates: managerProcedure
    .input(candidatesInput)
    .query(({ ctx, input }) => listCandidates(ctx.prisma, input)),
  create: managerProcedure
    .input(createShiftInput)
    .mutation(({ ctx, input }) => createShift(ctx.prisma, input, ctx)),
  update: managerProcedure
    .input(updateShiftInput)
    .mutation(({ ctx, input }) => updateShift(ctx.prisma, input, ctx)),
  move: managerProcedure
    .input(moveShiftInput)
    .mutation(({ ctx, input }) => moveShift(ctx.prisma, input, ctx)),
  remove: managerProcedure
    .input(idInput)
    .mutation(({ ctx, input }) => removeShift(ctx.prisma, input.id, ctx)),
});
