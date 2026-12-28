-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "StaffRole" AS ENUM ('BAKER', 'BARISTA', 'COUNTER', 'LEAD');

-- CreateEnum
CREATE TYPE "Access" AS ENUM ('MANAGER', 'STAFF');

-- CreateEnum
CREATE TYPE "WeekStatus" AS ENUM ('DRAFT', 'PUBLISHED');

-- CreateEnum
CREATE TYPE "ChangeType" AS ENUM ('PUBLISHED', 'ADDED', 'EDITED', 'REMOVED', 'OPENED', 'HANDED_OVER');

-- CreateEnum
CREATE TYPE "TimeOffType" AS ENUM ('VACATION', 'SICK', 'PERSONAL');

-- CreateEnum
CREATE TYPE "TimeOffStatus" AS ENUM ('PENDING', 'APPROVED', 'DECLINED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SwapStatus" AS ENUM ('ASKED', 'AGREED', 'APPROVED', 'DECLINED', 'CANCELLED');

-- CreateTable
CREATE TABLE "Location" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "timeZone" TEXT NOT NULL,

    CONSTRAINT "Location_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Employee" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "access" "Access" NOT NULL DEFAULT 'STAFF',
    "homeLocationId" TEXT NOT NULL,
    "roles" "StaffRole"[],
    "contractMinutes" INTEGER NOT NULL,
    "rateCents" INTEGER NOT NULL,

    CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Unavailability" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "weekday" INTEGER NOT NULL,
    "startMin" INTEGER NOT NULL,
    "endMin" INTEGER NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "Unavailability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScheduleWeek" (
    "id" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "weekStart" DATE NOT NULL,
    "status" "WeekStatus" NOT NULL DEFAULT 'DRAFT',
    "publishedAt" TIMESTAMPTZ(3),

    CONSTRAINT "ScheduleWeek_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Shift" (
    "id" TEXT NOT NULL,
    "weekId" TEXT NOT NULL,
    "employeeId" TEXT,
    "role" "StaffRole" NOT NULL,
    "day" DATE NOT NULL,
    "startMin" INTEGER NOT NULL,
    "endMin" INTEGER NOT NULL,
    "breakMin" INTEGER NOT NULL,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "endsAt" TIMESTAMPTZ(3) NOT NULL,
    "rateCents" INTEGER,
    "note" TEXT NOT NULL DEFAULT '',
    "changedAt" TIMESTAMPTZ(3),

    CONSTRAINT "Shift_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScheduleChange" (
    "id" TEXT NOT NULL,
    "weekId" TEXT NOT NULL,
    "type" "ChangeType" NOT NULL,
    "summary" TEXT NOT NULL,
    "detail" TEXT NOT NULL DEFAULT '',
    "actorId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScheduleChange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffingNeed" (
    "id" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "role" "StaffRole" NOT NULL,
    "weekday" INTEGER NOT NULL,
    "startMin" INTEGER NOT NULL,
    "endMin" INTEGER NOT NULL,
    "count" INTEGER NOT NULL,

    CONSTRAINT "StaffingNeed_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Closure" (
    "id" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "reason" TEXT NOT NULL,

    CONSTRAINT "Closure_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimeOff" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "type" "TimeOffType" NOT NULL,
    "firstDay" DATE NOT NULL,
    "lastDay" DATE NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "status" "TimeOffStatus" NOT NULL DEFAULT 'PENDING',
    "decidedById" TEXT,
    "decidedAt" TIMESTAMPTZ(3),
    "decisionNote" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TimeOff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SwapRequest" (
    "id" TEXT NOT NULL,
    "requesterId" TEXT NOT NULL,
    "colleagueId" TEXT NOT NULL,
    "shiftId" TEXT,
    "wantedShiftId" TEXT,
    "offered" TEXT NOT NULL,
    "wanted" TEXT,
    "note" TEXT NOT NULL DEFAULT '',
    "status" "SwapStatus" NOT NULL DEFAULT 'ASKED',
    "decidedById" TEXT,
    "decidedAt" TIMESTAMPTZ(3),
    "decisionNote" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SwapRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Location_name_key" ON "Location"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_name_key" ON "Employee"("name");

-- CreateIndex
CREATE INDEX "Employee_homeLocationId_idx" ON "Employee"("homeLocationId");

-- CreateIndex
CREATE INDEX "Unavailability_employeeId_idx" ON "Unavailability"("employeeId");

-- CreateIndex
CREATE INDEX "ScheduleWeek_weekStart_idx" ON "ScheduleWeek"("weekStart");

-- CreateIndex
CREATE UNIQUE INDEX "ScheduleWeek_locationId_weekStart_key" ON "ScheduleWeek"("locationId", "weekStart");

-- CreateIndex
CREATE INDEX "Shift_weekId_idx" ON "Shift"("weekId");

-- CreateIndex
CREATE INDEX "Shift_employeeId_startsAt_idx" ON "Shift"("employeeId", "startsAt");

-- CreateIndex
CREATE INDEX "ScheduleChange_weekId_createdAt_idx" ON "ScheduleChange"("weekId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "StaffingNeed_locationId_role_weekday_startMin_endMin_key" ON "StaffingNeed"("locationId", "role", "weekday", "startMin", "endMin");

-- CreateIndex
CREATE UNIQUE INDEX "Closure_locationId_day_key" ON "Closure"("locationId", "day");

-- CreateIndex
CREATE INDEX "TimeOff_employeeId_idx" ON "TimeOff"("employeeId");

-- CreateIndex
CREATE INDEX "TimeOff_status_idx" ON "TimeOff"("status");

-- CreateIndex
CREATE INDEX "SwapRequest_status_idx" ON "SwapRequest"("status");

-- CreateIndex
CREATE INDEX "SwapRequest_requesterId_idx" ON "SwapRequest"("requesterId");

-- CreateIndex
CREATE INDEX "SwapRequest_colleagueId_idx" ON "SwapRequest"("colleagueId");

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_homeLocationId_fkey" FOREIGN KEY ("homeLocationId") REFERENCES "Location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Unavailability" ADD CONSTRAINT "Unavailability_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduleWeek" ADD CONSTRAINT "ScheduleWeek_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Shift" ADD CONSTRAINT "Shift_weekId_fkey" FOREIGN KEY ("weekId") REFERENCES "ScheduleWeek"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Shift" ADD CONSTRAINT "Shift_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduleChange" ADD CONSTRAINT "ScheduleChange_weekId_fkey" FOREIGN KEY ("weekId") REFERENCES "ScheduleWeek"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScheduleChange" ADD CONSTRAINT "ScheduleChange_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffingNeed" ADD CONSTRAINT "StaffingNeed_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Closure" ADD CONSTRAINT "Closure_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeOff" ADD CONSTRAINT "TimeOff_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimeOff" ADD CONSTRAINT "TimeOff_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SwapRequest" ADD CONSTRAINT "SwapRequest_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SwapRequest" ADD CONSTRAINT "SwapRequest_colleagueId_fkey" FOREIGN KEY ("colleagueId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SwapRequest" ADD CONSTRAINT "SwapRequest_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SwapRequest" ADD CONSTRAINT "SwapRequest_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "Shift"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SwapRequest" ADD CONSTRAINT "SwapRequest_wantedShiftId_fkey" FOREIGN KEY ("wantedShiftId") REFERENCES "Shift"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Rules Prisma has no syntax for, so they live only here.

-- One person cannot be in two places at once, and cannot have two requests for the same days
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "Shift" ADD CONSTRAINT "Shift_no_overlap"
  EXCLUDE USING gist ("employeeId" WITH =, tstzrange("startsAt", "endsAt") WITH &&)
  WHERE ("employeeId" IS NOT NULL);
ALTER TABLE "TimeOff" ADD CONSTRAINT "TimeOff_no_overlap"
  EXCLUDE USING gist ("employeeId" WITH =, daterange("firstDay", "lastDay", '[]') WITH &&)
  WHERE ("status" IN ('PENDING', 'APPROVED'));

-- A shift is part of one undecided request at most
CREATE UNIQUE INDEX "SwapRequest_one_open_per_shift" ON "SwapRequest"("shiftId")
  WHERE "status" IN ('ASKED', 'AGREED');

ALTER TABLE "ScheduleWeek" ADD CONSTRAINT "ScheduleWeek_monday"
  CHECK (EXTRACT(ISODOW FROM "weekStart") = 1);
ALTER TABLE "Shift" ADD CONSTRAINT "Shift_times"
  CHECK ("startMin" BETWEEN 0 AND 1439 AND "endMin" > "startMin" AND "endsAt" > "startsAt"
    AND "breakMin" >= 0 AND "breakMin" < "endMin" - "startMin");
ALTER TABLE "Shift" ADD CONSTRAINT "Shift_rate_with_person"
  CHECK (("employeeId" IS NULL) = ("rateCents" IS NULL));
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_contract"
  CHECK ("contractMinutes" BETWEEN 0 AND 2880 AND "rateCents" > 0);
ALTER TABLE "Unavailability" ADD CONSTRAINT "Unavailability_window"
  CHECK ("weekday" BETWEEN 1 AND 7 AND "startMin" >= 0 AND "endMin" > "startMin" AND "endMin" <= 1440);
ALTER TABLE "StaffingNeed" ADD CONSTRAINT "StaffingNeed_window"
  CHECK ("weekday" BETWEEN 1 AND 7 AND "count" > 0
    AND "startMin" BETWEEN 0 AND 1439 AND "endMin" > "startMin" AND "endMin" <= "startMin" + 1440);
ALTER TABLE "TimeOff" ADD CONSTRAINT "TimeOff_days" CHECK ("lastDay" >= "firstDay");
