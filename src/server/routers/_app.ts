import { router } from '../trpc';
import { scheduleRouter } from './schedule';
import { sessionRouter } from './session';
import { staffingRouter } from './staffing';

export const appRouter = router({
  session: sessionRouter,
  schedule: scheduleRouter,
  staffing: staffingRouter,
});

export type AppRouter = typeof appRouter;
