import { idInput, personWeekInput, unavailabilityInput, updatePersonInput } from '@/lib/validation';
import {
  addUnavailability,
  getPerson,
  listPeople,
  removeUnavailability,
  updatePerson,
} from '../people';
import { managerProcedure, router, staffProcedure } from '../trpc';

export const peopleRouter = router({
  list: managerProcedure.query(({ ctx }) => listPeople(ctx.prisma, ctx.today)),
  get: staffProcedure
    .input(personWeekInput)
    .query(({ ctx, input }) => getPerson(ctx, input.id, input.weekStart)),
  update: managerProcedure
    .input(updatePersonInput)
    .mutation(({ ctx, input }) => updatePerson(ctx, input)),
  addUnavailability: staffProcedure
    .input(unavailabilityInput)
    .mutation(({ ctx, input }) => addUnavailability(ctx, input)),
  removeUnavailability: staffProcedure
    .input(idInput)
    .mutation(({ ctx, input }) => removeUnavailability(ctx, input.id)),
});
