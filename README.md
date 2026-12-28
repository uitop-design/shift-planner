# Shift Planner

Weekly shift planning for Pennyloaf, a made-up chain of bakery cafés. Managers fill a week grid per
location, see at once where people are missing and who may not work a shift, publish the week and
decide on swaps and time off. Everybody else sees their own shifts and asks for changes.

## Features

- Week grid of people and days per location: create, edit, delete, drag a shift to another day or
  person, keep a shift open until somebody is found
- Staffing needs per role, weekday and hours; the grid shows gaps and surplus under each day,
  closed days need nobody
- Rule checks on every assignment: some block it, others are warnings the planner has to accept
- The shift dialog ranks all people for the chosen hours and says what speaks against each of them
- Draft weeks are hidden from staff; after publishing every change is marked and logged
- Copy the previous week; whoever cannot work this time leaves an open shift with the reason
- Hand over or swap shifts: a colleague agrees, then a manager decides with the rules checked again
- Time-off requests; an approval opens the shifts planned on those days
- People with roles, weekly contract, hourly rate, hours they cannot work and a four-week schedule
- Overview with coverage, open shifts, hours and labour cost per location, a plain SVG cost chart
  over eight weeks, coverage gaps and requests that wait for a decision
- User switcher instead of a login: pick a person, the server applies that person's rights
- Seed data: 3 locations in two time zones, 29 people and 857 shifts from 16 November 2026 to
  10 January 2027

## Screenshots

<img width="1440" alt="Published week with an open shift, coverage rows and the change log" src="docs/screenshots/schedule.png" />

<img width="1440" alt="Shift dialog with ranked people and two warnings" src="docs/screenshots/shift-dialog.png" />

<img width="1440" alt="Overview with coverage, labour cost chart, gaps and pending requests" src="docs/screenshots/overview.png" />

<img width="1440" alt="Swap and time-off requests waiting for a manager" src="docs/screenshots/requests.png" />

## Stack

- Next.js 15 (App Router), React 19, TypeScript
- tRPC 11 with superjson, TanStack Query, Zod 4
- Prisma 6, PostgreSQL 17 with `btree_gist`
- Tailwind CSS 4, Biome for lint and format; the chart is plain SVG

## Setup

Needs Node 22 and Docker.

```bash
cp .env.example .env
docker compose up -d
npm install              # also generates the Prisma client
npm run db:migrate
npm run db:seed          # clears the database and fills it again
npm run dev              # http://localhost:3000
```

Production: `npm run build`, `npm run db:deploy`, `npm start`. Checks: `npm run typecheck` and
`npm run lint`.

## Environment

| Variable        | Default                                                          | Description                                            |
| --------------- | ---------------------------------------------------------------- | ------------------------------------------------------ |
| `DATABASE_URL`  | `postgresql://shifts:shifts@localhost:5432/shifts?schema=public` | Prisma connection string                               |
| `POSTGRES_PORT` | `5432`                                                           | Host port published by docker compose                  |
| `PLANNER_NOW`   | unset                                                            | Start the app clock at this moment, then let it run on |

The seed is written around Monday, 28 December 2026. On a later day, start with
`PLANNER_NOW=2026-12-28T09:30:00+01:00` to see the demo as in the screenshots.

## How it works

**Rules.** The server checks them in the transaction that stores the change.

| Rule                                                      | Effect  |
| --------------------------------------------------------- | ------- |
| Overlaps another shift, at any location                   | blocks  |
| Less than 11 h rest before or after another shift         | blocks  |
| Not trained for the role                                  | blocks  |
| Approved time off                                         | blocks  |
| More than 48 h in the week                                | blocks  |
| More hours than the contract                              | warning |
| Hours the person said they cannot work                    | warning |
| Time off asked for, not decided yet                       | warning |
| Longer than 6 h with a break under 30 min, also when open | warning |

A warning is only accepted by name: if a new one appears between opening the dialog and saving, the
save fails and lists it. A shift is at most 12 h long.

**Two planners at once.** A change locks its weeks and people, so two managers cannot book one
person twice from different locations. Exclusion constraints in PostgreSQL reject overlapping shifts
of one person and overlapping time off even without those locks.

**Time.** A shift is stored as wall clock minutes of the day it starts on, plus the two instants
worked out from the time zone of its location. 22:00–06:00 belongs to the first day and its week.
Overlap, rest and paid hours use the instants, so a baker is paid 6.5 h for that shift with a 30 min
break when clocks go forward and 8.5 h when they go back, and rest is right between Madrid and
Lisbon time. A start that is skipped in spring moves forward by an hour; of a repeated hour the
first one counts.

**Coverage.** Needs are compared with assigned shifts per calendar day, so the part after midnight
counts on the next day. Open shifts cover nothing. A surplus of up to an hour is treated as a
handover and not shown. Closed days have no needs.

**Publishing.** A week needs at least one shift, and nothing in it may break a blocking rule. Open
shifts and gaps are listed in the dialog but do not stop it. Later changes go into the log with the
author, the difference and the accepted warnings. A published week does not go back to draft.

**Copying.** Only into a draft. Wall clock times stay, instants are worked out again. Shifts on
closed days are skipped, notes are not copied, and existing shifts are replaced only after a
confirmation.

**Swaps and time off.** Only published shifts that have not started can change hands, each in one
open request at a time; the dialog offers swaps within the same week. Editing the hours or the
person cancels it. Shifts that an approved time off opened stay open if the time off is cancelled
later. Managers cannot decide their own requests.

**Money.** Whole cents. A shift keeps the hourly rate of the person it is given to; a new rate
applies to shifts from today on.

**Rights.** The switcher stores the picked person in the `planner-user` cookie. This is a stand-in
for real authentication, not a protection.

| Action                                        | Who                     |
| --------------------------------------------- | ----------------------- |
| Plan, publish, copy, staffing needs, overview | managers                |
| Edit roles, contract and rate                 | managers                |
| Decide swaps and time off                     | managers, not their own |
| See published weeks, without cost and log     | everybody               |
| Own schedule, unavailable hours, requests     | everybody               |

## API

tRPC under `/api/trpc`, called by the UI through typed hooks.

| Procedure                                                    | Access    | Description                                       |
| ------------------------------------------------------------ | --------- | ------------------------------------------------- |
| `session.waiting`                                            | everybody | Number of requests waiting for the current person |
| `schedule.week`                                              | everybody | Grid, coverage, and for managers totals and log   |
| `schedule.publish`, `schedule.copyPrevious`                  | managers  | See above                                         |
| `shift.candidates`                                           | managers  | All people ranked for given hours, with issues    |
| `shift.create`, `shift.update`, `shift.move`, `shift.remove` | managers  | Changes take the accepted warning codes           |
| `staffing.get`, `staffing.saveNeed`, `staffing.removeNeed`   | managers  | Needs of a location                               |
| `staffing.addClosure`, `staffing.removeClosure`              | managers  | Closed days                                       |
| `swap.list`, `swap.options`                                  | everybody | Requests; who can take or swap a shift            |
| `swap.request`, `swap.answer`, `swap.cancel`                 | everybody | Own requests and the colleague's answer           |
| `swap.decide`, `timeOff.decide`                              | managers  | Approve or decline                                |
| `timeOff.list`, `timeOff.request`, `timeOff.cancel`          | everybody | Own time off, managers see all                    |
| `people.list`, `people.update`                               | managers  |                                                   |
| `people.get`                                                 | everybody | Four-week schedule, own only for staff            |
| `people.addUnavailability`, `people.removeUnavailability`    | everybody | Own only for staff                                |
| `report.overview`                                            | managers  | Numbers of the overview page                      |

Broken rules answer with `409` and the list of issues, managers' procedures with `403` for staff,
and records of other people with `404`.

## Project structure

```
prisma/              schema, migration with constraints, seed
src/
  app/               pages and the tRPC route
  components/
    schedule/        week grid, coverage rows, shift dialog, publish and copy, change log
    staffing/        needs and closed days
    people/          list, personal schedule, dialogs
    requests/        swap and time-off cards, decisions
    reports/         overview and cost chart
  lib/               rules, coverage, clock and day helpers, money, input schemas
  server/            transactions, locks, change log, reports
    routers/         tRPC procedures
docs/screenshots/
```
