import { router } from '../trpc';
import { scheduleRouter } from './schedule';
import { sessionRouter } from './session';
import { shiftRouter } from './shift';
import { staffingRouter } from './staffing';

export const appRouter = router({
  session: sessionRouter,
  schedule: scheduleRouter,
  shift: shiftRouter,
  staffing: staffingRouter,
});

export type AppRouter = typeof appRouter;
