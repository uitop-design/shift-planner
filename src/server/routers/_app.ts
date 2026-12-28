import { router } from '../trpc';
import { scheduleRouter } from './schedule';
import { sessionRouter } from './session';
import { shiftRouter } from './shift';
import { staffingRouter } from './staffing';
import { swapRouter } from './swap';
import { timeOffRouter } from './time-off';

export const appRouter = router({
  session: sessionRouter,
  schedule: scheduleRouter,
  shift: shiftRouter,
  staffing: staffingRouter,
  timeOff: timeOffRouter,
  swap: swapRouter,
});

export type AppRouter = typeof appRouter;
