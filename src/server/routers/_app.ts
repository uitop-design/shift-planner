import { router } from '../trpc';
import { peopleRouter } from './people';
import { reportRouter } from './report';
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
  people: peopleRouter,
  report: reportRouter,
});

export type AppRouter = typeof appRouter;
