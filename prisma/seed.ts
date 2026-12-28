import {
  type ChangeType,
  PrismaClient,
  type StaffRole,
  type SwapStatus,
  type TimeOffStatus,
  type TimeOffType,
} from '@prisma/client';
import { toInstant } from '../src/lib/clock-time';
import { addDays, type Day, mondayOf, toDate } from '../src/lib/days';
import { checkAssignment, type PlannedPerson, type PlannedShift } from '../src/lib/rules';
import { describeShift } from '../src/lib/shift-text';

const prisma = new PrismaClient();

/** The demo is written around this Monday morning. The week of this day is the current one. */
const TODAY: Day = '2026-12-28';
const FIRST_WEEK: Day = '2026-11-16';
const LAST_WEEK: Day = '2027-01-04';

const LOCATIONS = {
  harbour: { name: 'Harbour Street', address: '12 Harbour Street', timeZone: 'Europe/Madrid' },
  station: { name: 'Station Arcade', address: 'Unit 4, Station Arcade', timeZone: 'Europe/Madrid' },
  // Across the border river, one hour behind the other two
  bridge: { name: 'Bridge End', address: '1 Bridge End', timeZone: 'Europe/Lisbon' },
} as const;
type Place = keyof typeof LOCATIONS;

type Slot = [weekdays: number[], start: string, end: string, role: StaffRole, breakMin?: number];
type Person = {
  id: string;
  name: string;
  home: Place;
  roles: StaffRole[];
  hours: number;
  rate: number;
  manager?: boolean;
  /** Usual week. Exceptions are listed further down. */
  usual: Slot[];
  unavailable?: [weekdays: number[], from: string, to: string, reason: string][];
};

const EARLY = ['07:00', '15:00'] as const;
const LATE = ['11:00', '19:00'] as const;
const NIGHT = ['22:00', '06:00'] as const;

const PEOPLE: Person[] = [
  {
    id: 'agnes-brandreth',
    name: 'Agnes Brandreth',
    home: 'harbour',
    roles: [],
    hours: 37.5,
    rate: 2480,
    manager: true,
    usual: [],
  },
  {
    id: 'casimir-vell',
    name: 'Casimir Vell',
    home: 'harbour',
    roles: ['LEAD', 'BARISTA'],
    hours: 37.5,
    rate: 1890,
    manager: true,
    usual: [[[1, 2, 3, 4, 5], ...EARLY, 'LEAD']],
  },
  {
    id: 'rosalind-okoro',
    name: 'Rosalind Okoro',
    home: 'harbour',
    roles: ['LEAD', 'BARISTA', 'COUNTER'],
    hours: 37.5,
    rate: 1740,
    usual: [
      [[1, 2, 5], ...EARLY, 'BARISTA'],
      [[6, 7], ...EARLY, 'LEAD'],
    ],
  },
  {
    id: 'anselm-quigg',
    name: 'Anselm Quigg',
    home: 'harbour',
    roles: ['BAKER'],
    hours: 37.5,
    rate: 1720,
    usual: [[[1, 2, 3, 4, 5], ...NIGHT, 'BAKER']],
  },
  {
    id: 'pilar-montrose',
    name: 'Pilar Montrose',
    home: 'harbour',
    roles: ['BAKER'],
    hours: 37.5,
    rate: 1690,
    usual: [[[3, 4, 5, 6, 7], ...NIGHT, 'BAKER']],
  },
  {
    id: 'yannick-thorsby',
    name: 'Yannick Thorsby',
    home: 'harbour',
    roles: ['BAKER', 'COUNTER'],
    hours: 30,
    rate: 1610,
    usual: [[[1, 2, 6, 7], ...NIGHT, 'BAKER']],
  },
  {
    id: 'imogen-castellane',
    name: 'Imogen Castellane',
    home: 'harbour',
    roles: ['BARISTA', 'COUNTER'],
    hours: 37.5,
    rate: 1460,
    usual: [[[1, 2, 3, 4, 5], ...LATE, 'BARISTA']],
  },
  {
    id: 'leopold-rinaldi',
    name: 'Leopold Rinaldi',
    home: 'harbour',
    roles: ['BARISTA'],
    hours: 30,
    rate: 1430,
    usual: [[[3, 4, 6, 7], ...EARLY, 'BARISTA']],
  },
  {
    id: 'juno-aldercott',
    name: 'Juno Aldercott',
    home: 'harbour',
    roles: ['BARISTA', 'COUNTER'],
    hours: 15,
    rate: 1290,
    usual: [[[6, 7], ...LATE, 'BARISTA']],
    unavailable: [[[1, 2, 3, 4], '08:00', '16:00', 'lectures']],
  },
  {
    id: 'magnus-ferreira',
    name: 'Magnus Ferreira',
    home: 'harbour',
    roles: ['COUNTER'],
    hours: 37.5,
    rate: 1390,
    usual: [[[1, 2, 3, 4, 5], ...EARLY, 'COUNTER']],
  },
  {
    id: 'wilhelmina-drost',
    name: 'Wilhelmina Drost',
    home: 'harbour',
    roles: ['COUNTER', 'BARISTA'],
    hours: 30,
    rate: 1390,
    usual: [[[1, 2, 3, 4], ...LATE, 'COUNTER']],
  },
  {
    id: 'kofi-lindgren',
    name: 'Kofi Lindgren',
    home: 'harbour',
    roles: ['COUNTER'],
    hours: 22.5,
    rate: 1340,
    usual: [
      [[5], ...LATE, 'COUNTER'],
      [[6, 7], ...EARLY, 'COUNTER'],
    ],
  },
  {
    id: 'esme-tarrant',
    name: 'Esme Tarrant',
    home: 'harbour',
    roles: ['COUNTER'],
    hours: 15,
    rate: 1260,
    usual: [[[6, 7], ...LATE, 'COUNTER']],
    unavailable: [[[2, 3], '14:00', '18:00', 'language course']],
  },
  {
    id: 'benedikt-amsel',
    name: 'Benedikt Amsel',
    home: 'station',
    roles: ['LEAD', 'BARISTA'],
    hours: 37.5,
    rate: 1810,
    usual: [[[1, 2, 3, 4, 5], '06:00', '14:00', 'LEAD']],
  },
  {
    id: 'nadia-corvane',
    name: 'Nadia Corvane',
    home: 'station',
    roles: ['LEAD', 'BARISTA'],
    hours: 30,
    rate: 1660,
    usual: [
      [[2, 3, 4], '06:00', '14:00', 'BARISTA'],
      [[6], '06:00', '14:00', 'LEAD'],
    ],
    unavailable: [[[1, 5], '13:00', '24:00', 'school pickup']],
  },
  {
    id: 'florian-teague',
    name: 'Florian Teague',
    home: 'station',
    roles: ['BARISTA'],
    hours: 37.5,
    rate: 1450,
    usual: [[[1, 2, 3, 4, 5], '12:00', '20:00', 'BARISTA']],
  },
  {
    id: 'priya-vantongeren',
    name: 'Priya Vantongeren',
    home: 'station',
    roles: ['BARISTA', 'COUNTER'],
    hours: 30,
    rate: 1440,
    usual: [
      [[1, 5, 6], '06:00', '14:00', 'BARISTA'],
      [[2], '06:00', '14:00', 'COUNTER'],
    ],
  },
  {
    id: 'gareth-osei-lund',
    name: 'Gareth Osei-Lund',
    home: 'station',
    roles: ['COUNTER'],
    hours: 37.5,
    rate: 1370,
    usual: [[[1, 2, 3, 4, 5], '12:00', '20:00', 'COUNTER']],
    unavailable: [[[2], '06:00', '11:00', 'physiotherapy']],
  },
  {
    id: 'lucinda-marsh',
    name: 'Lucinda Marsh',
    home: 'station',
    roles: ['COUNTER', 'BARISTA'],
    hours: 30,
    rate: 1390,
    usual: [[[1, 4, 5, 6], '06:00', '14:00', 'COUNTER']],
  },
  {
    id: 'hugo-penhallow',
    name: 'Hugo Penhallow',
    home: 'station',
    roles: ['BAKER'],
    hours: 37.5,
    rate: 1640,
    usual: [[[2, 3, 4, 5, 6], '05:00', '13:00', 'BAKER']],
  },
  {
    id: 'thea-birkeland',
    name: 'Thea Birkeland',
    home: 'station',
    roles: ['BAKER', 'BARISTA'],
    hours: 15,
    rate: 1480,
    usual: [
      [[1], '05:00', '13:00', 'BAKER'],
      [[6], '12:00', '20:00', 'BARISTA'],
    ],
  },
  {
    id: 'ravi-stellan',
    name: 'Ravi Stellan',
    home: 'station',
    roles: ['COUNTER'],
    hours: 15,
    rate: 1270,
    usual: [
      [[3], '06:00', '14:00', 'COUNTER'],
      [[6], '12:00', '20:00', 'COUNTER'],
    ],
  },
  {
    id: 'ines-carvalhal',
    name: 'Inês Carvalhal',
    home: 'bridge',
    roles: ['LEAD', 'COUNTER'],
    hours: 37.5,
    rate: 1690,
    usual: [[[2, 3, 4, 5, 6], '08:00', '16:00', 'LEAD']],
  },
  {
    id: 'duarte-moncrieff',
    name: 'Duarte Moncrieff',
    home: 'bridge',
    roles: ['LEAD', 'BARISTA'],
    hours: 37.5,
    rate: 1560,
    usual: [
      [[2, 3, 4, 5], '08:00', '16:00', 'BARISTA'],
      [[7], '08:00', '16:00', 'LEAD'],
    ],
  },
  {
    id: 'salome-wickers',
    name: 'Salome Wickers',
    home: 'bridge',
    roles: ['BARISTA', 'COUNTER'],
    hours: 22.5,
    rate: 1380,
    usual: [[[6, 7], '08:00', '16:00', 'BARISTA']],
  },
  {
    id: 'otto-breckan',
    name: 'Otto Breckan',
    home: 'bridge',
    roles: ['COUNTER'],
    hours: 37.5,
    rate: 1340,
    usual: [[[2, 3, 4, 5, 6], '10:00', '18:00', 'COUNTER']],
  },
  {
    id: 'marguerite-sol',
    name: 'Marguerite Sol',
    home: 'bridge',
    roles: ['BAKER'],
    hours: 37.5,
    rate: 1620,
    usual: [[[2, 3, 4, 5, 6], '05:00', '13:00', 'BAKER']],
  },
  {
    id: 'edmund-achterhuis',
    name: 'Edmund Achterhuis',
    home: 'bridge',
    roles: ['BAKER', 'COUNTER'],
    hours: 15,
    rate: 1580,
    usual: [[[7], '05:00', '13:00', 'BAKER']],
  },
  {
    id: 'lila-fontenay',
    name: 'Lila Fontenay',
    home: 'bridge',
    roles: ['BARISTA', 'COUNTER'],
    hours: 15,
    rate: 1330,
    usual: [
      [[6], '10:00', '18:00', 'BARISTA'],
      [[7], '10:00', '18:00', 'COUNTER'],
    ],
  },
];

const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];
const MON_SAT = [1, 2, 3, 4, 5, 6];
const TUE_SUN = [2, 3, 4, 5, 6, 7];

const NEEDS: Record<Place, [...Slot, count?: number][]> = {
  harbour: [
    [ALL_DAYS, ...NIGHT, 'BAKER', 0, 2],
    [ALL_DAYS, ...EARLY, 'LEAD'],
    [ALL_DAYS, ...EARLY, 'BARISTA'],
    [ALL_DAYS, ...LATE, 'BARISTA'],
    [ALL_DAYS, ...EARLY, 'COUNTER'],
    [ALL_DAYS, ...LATE, 'COUNTER'],
  ],
  station: [
    [MON_SAT, '05:00', '13:00', 'BAKER'],
    [MON_SAT, '06:00', '14:00', 'LEAD'],
    [MON_SAT, '06:00', '14:00', 'BARISTA'],
    [MON_SAT, '12:00', '20:00', 'BARISTA'],
    [MON_SAT, '06:00', '14:00', 'COUNTER'],
    [MON_SAT, '12:00', '20:00', 'COUNTER'],
  ],
  bridge: [
    [TUE_SUN, '05:00', '13:00', 'BAKER'],
    [TUE_SUN, '08:00', '16:00', 'LEAD'],
    [TUE_SUN, '08:00', '16:00', 'BARISTA'],
    [[6], '10:00', '18:00', 'BARISTA'],
    [TUE_SUN, '10:00', '18:00', 'COUNTER'],
  ],
};

const CLOSURES: [Day, string][] = [
  ['2026-12-25', 'Christmas Day'],
  ['2027-01-01', "New Year's Day"],
];

type Off = {
  who: string;
  type: TimeOffType;
  first: Day;
  last: Day;
  status: TimeOffStatus;
  note?: string;
  asked: string;
  decided?: string;
  answer?: string;
};
const TIME_OFF: Off[] = [
  {
    who: 'magnus-ferreira',
    type: 'VACATION',
    first: '2026-11-23',
    last: '2026-11-27',
    status: 'APPROVED',
    asked: '2026-10-29T10:12',
    decided: '2026-10-30T09:05',
  },
  {
    who: 'florian-teague',
    type: 'SICK',
    first: '2026-12-08',
    last: '2026-12-09',
    status: 'APPROVED',
    note: 'Fever since last night',
    asked: '2026-12-08T07:20',
    decided: '2026-12-08T07:41',
    answer: 'Get well soon',
  },
  {
    who: 'imogen-castellane',
    type: 'VACATION',
    first: '2026-12-14',
    last: '2026-12-16',
    status: 'APPROVED',
    asked: '2026-11-20T13:30',
    decided: '2026-11-23T10:15',
  },
  {
    who: 'florian-teague',
    type: 'VACATION',
    first: '2026-12-30',
    last: '2027-01-03',
    status: 'APPROVED',
    note: 'Visiting family over New Year',
    asked: '2026-12-14T15:02',
    decided: '2026-12-15T09:30',
  },
  {
    who: 'magnus-ferreira',
    type: 'PERSONAL',
    first: '2026-12-30',
    last: '2026-12-30',
    status: 'APPROVED',
    note: 'Handing over the keys of the old flat',
    asked: '2026-12-10T12:48',
    decided: '2026-12-11T09:22',
  },
  {
    who: 'salome-wickers',
    type: 'VACATION',
    first: '2027-01-02',
    last: '2027-01-03',
    status: 'APPROVED',
    asked: '2026-12-15T19:25',
    decided: '2026-12-16T09:12',
  },
  {
    who: 'hugo-penhallow',
    type: 'SICK',
    first: '2026-12-28',
    last: '2026-12-29',
    status: 'APPROVED',
    note: 'Back pain, seeing the doctor on Tuesday',
    asked: '2026-12-27T18:44',
    decided: '2026-12-27T19:10',
    answer: 'Rest well, Edmund can cover Tuesday',
  },
  {
    who: 'leopold-rinaldi',
    type: 'VACATION',
    first: '2027-01-04',
    last: '2027-01-08',
    status: 'APPROVED',
    asked: '2026-12-09T11:26',
    decided: '2026-12-10T08:50',
  },
  {
    who: 'otto-breckan',
    type: 'PERSONAL',
    first: '2026-12-31',
    last: '2026-12-31',
    status: 'DECLINED',
    note: "New Year's Eve with friends",
    asked: '2026-12-17T16:40',
    decided: '2026-12-18T10:02',
    answer: 'Nobody else can take the counter that day, sorry',
  },
  {
    who: 'marguerite-sol',
    type: 'PERSONAL',
    first: '2027-01-07',
    last: '2027-01-08',
    status: 'PENDING',
    note: 'Moving to a new flat',
    asked: '2026-12-26T12:18',
  },
  {
    who: 'imogen-castellane',
    type: 'VACATION',
    first: '2027-01-18',
    last: '2027-01-24',
    status: 'PENDING',
    asked: '2026-12-22T17:35',
  },
  {
    who: 'casimir-vell',
    type: 'VACATION',
    first: '2027-02-08',
    last: '2027-02-12',
    status: 'PENDING',
    note: 'Winter break with the kids',
    asked: '2026-12-23T08:55',
  },
];

/** Someone else took a shift that a person on leave left open. */
const COVERS: [Day, from: string, to: string][] = [
  ['2026-11-24', 'magnus-ferreira', 'kofi-lindgren'],
  ['2026-11-26', 'magnus-ferreira', 'esme-tarrant'],
  ['2026-12-08', 'florian-teague', 'thea-birkeland'],
  ['2026-12-14', 'imogen-castellane', 'juno-aldercott'],
  ['2026-12-16', 'imogen-castellane', 'rosalind-okoro'],
  ['2026-12-29', 'hugo-penhallow', 'edmund-achterhuis'],
  ['2026-12-30', 'florian-teague', 'thea-birkeland'],
];

/** Shifts on top of the usual week, mostly for the holiday season. */
const EXTRA: [
  Place,
  who: string | null,
  Day,
  start: string,
  end: string,
  StaffRole,
  note?: string,
][] = [
  ['harbour', 'esme-tarrant', '2026-12-11', '12:00', '16:00', 'COUNTER', 'Christmas market stall'],
  [
    'harbour',
    'juno-aldercott',
    '2026-12-18',
    '12:00',
    '18:00',
    'BARISTA',
    'Christmas market stall',
  ],
  ['harbour', 'kofi-lindgren', '2026-12-23', '08:00', '14:00', 'COUNTER', 'Cake pickups'],
  ['harbour', 'esme-tarrant', '2026-12-24', '08:00', '14:00', 'COUNTER', 'Cake pickups'],
  ['station', 'ravi-stellan', '2026-12-22', '12:00', '18:00', 'COUNTER', 'Holiday travellers'],
  ['station', 'thea-birkeland', '2026-12-23', '06:00', '12:00', 'BAKER', 'Holiday travellers'],
  ['bridge', 'salome-wickers', '2026-12-22', '09:00', '15:00', 'COUNTER', 'Cake pickups'],
  ['bridge', 'edmund-achterhuis', '2026-12-23', '05:00', '11:00', 'BAKER', 'Cake pickups'],
  ['harbour', 'esme-tarrant', '2026-12-29', '12:00', '16:00', 'COUNTER', 'Stocktaking help'],
  ['bridge', 'salome-wickers', '2026-12-31', '08:00', '14:00', 'COUNTER', "New Year's Eve orders"],
  ['harbour', null, '2027-01-05', '12:00', '18:00', 'COUNTER', 'Kings cake pickups'],
];

type SeedShift = PlannedShift & {
  location: Place;
  who: string | null;
  startMin: number;
  endMin: number;
  note: string;
  changedAt?: Date;
};

function minutes(text: string): number {
  const [hours, mins] = text.split(':').map(Number);
  return (hours ?? 0) * 60 + (mins ?? 0);
}

function window(start: string, end: string): [number, number] {
  const from = minutes(start);
  const to = minutes(end);
  return [from, to > from ? to : to + 1440];
}

/** Local time of the head office, as written in the lists above. */
function at(text: string): Date {
  const [day = TODAY, time = '09:00'] = text.split('T');
  return toInstant(day, minutes(time), 'Europe/Madrid');
}

let created = 0;
function makeShift(
  location: Place,
  who: string | null,
  day: Day,
  start: string,
  end: string,
  role: StaffRole,
  note = '',
): SeedShift {
  const [startMin, endMin] = window(start, end);
  const { timeZone, name } = LOCATIONS[location];
  created += 1;
  return {
    id: `shift-${String(created).padStart(4, '0')}`,
    location,
    who,
    day,
    startMin,
    endMin,
    startsAt: toInstant(day, startMin, timeZone),
    endsAt: toInstant(day, endMin, timeZone),
    breakMin: endMin - startMin > 360 ? 30 : 0,
    role,
    note,
    place: name,
    zone: timeZone,
  };
}

function planShifts(): SeedShift[] {
  const shifts: SeedShift[] = [];
  const closed = CLOSURES.map(([day]) => day);
  for (let monday = FIRST_WEEK; monday <= LAST_WEEK; monday = addDays(monday, 7)) {
    for (const person of PEOPLE) {
      for (const [weekdays, start, end, role] of person.usual) {
        for (const weekday of weekdays) {
          const day = addDays(monday, weekday - 1);
          if (closed.includes(day)) continue;
          // No bread is needed for a closed day, so the night before ends at midnight
          const eve = start === NIGHT[0] && closed.includes(addDays(day, 1));
          shifts.push(
            eve
              ? makeShift(person.home, person.id, day, '18:00', '00:00', role, 'Holiday orders')
              : makeShift(person.home, person.id, day, start, end, role),
          );
        }
      }
    }
  }
  for (const off of TIME_OFF) {
    if (off.status !== 'APPROVED') continue;
    for (const shift of shifts) {
      if (shift.who === off.who && shift.day >= off.first && shift.day <= off.last) {
        const cover = COVERS.find(([day, from]) => day === shift.day && from === off.who);
        shift.who = cover?.[2] ?? null;
      }
    }
  }
  for (const [location, who, day, start, end, role, note] of EXTRA) {
    shifts.push(makeShift(location, who, day, start, end, role, note));
  }
  return shifts;
}

/** The demo data has to pass the same rules as the app, warnings are allowed. */
function verify(shifts: SeedShift[]): number {
  let warnings = 0;
  for (const person of PEOPLE) {
    const own = shifts.filter((shift) => shift.who === person.id);
    const planned: PlannedPerson = {
      name: person.name,
      roles: person.roles,
      contractMinutes: person.hours * 60,
      zone: LOCATIONS[person.home].timeZone,
      shifts: own,
      timeOff: TIME_OFF.filter((off) => off.who === person.id)
        .filter((off) => off.status === 'APPROVED' || off.status === 'PENDING')
        .map((off) => ({
          firstDay: off.first,
          lastDay: off.last,
          approved: off.status === 'APPROVED',
        })),
      unavailability: (person.unavailable ?? []).flatMap(([weekdays, from, to, reason]) =>
        weekdays.map((weekday) => ({
          weekday,
          startMin: minutes(from),
          endMin: minutes(to),
          reason,
        })),
      ),
    };
    for (const shift of own) {
      for (const issue of checkAssignment(planned, shift)) {
        if (issue.blocking) {
          throw new Error(`${person.name}, ${describeShift(shift, shift.place)}: ${issue.message}`);
        }
        warnings += 1;
      }
    }
  }
  return warnings;
}

async function main() {
  await prisma.$transaction([
    prisma.scheduleWeek.deleteMany(),
    prisma.employee.deleteMany(),
    prisma.location.deleteMany(),
  ]);

  const places = Object.keys(LOCATIONS) as Place[];
  const names = new Map(PEOPLE.map((person) => [person.id, person.name]));
  const rates = new Map(PEOPLE.map((person) => [person.id, person.rate]));

  for (const place of places) {
    await prisma.location.create({
      data: {
        id: place,
        ...LOCATIONS[place],
        needs: {
          create: NEEDS[place].flatMap(([weekdays, start, end, role, , count = 1]) => {
            const [startMin, endMin] = window(start, end);
            return weekdays.map((weekday) => ({ role, weekday, startMin, endMin, count }));
          }),
        },
        closures: {
          create: CLOSURES.map(([day, reason]) => ({ day: toDate(day), reason })),
        },
      },
    });
  }

  for (const person of PEOPLE) {
    await prisma.employee.create({
      data: {
        id: person.id,
        name: person.name,
        access: person.manager ? 'MANAGER' : 'STAFF',
        homeLocationId: person.home,
        roles: person.roles,
        contractMinutes: person.hours * 60,
        rateCents: person.rate,
        unavailability: {
          create: (person.unavailable ?? []).flatMap(([weekdays, from, to, reason]) =>
            weekdays.map((weekday) => ({
              weekday,
              startMin: minutes(from),
              endMin: minutes(to),
              reason,
            })),
          ),
        },
      },
    });
  }

  const shifts = planShifts();
  const find = (who: string | null, day: Day, role?: StaffRole) => {
    const shift = shifts.find((s) => s.who === who && s.day === day && (!role || s.role === role));
    if (!shift) throw new Error(`No shift of ${who} on ${day}`);
    return shift;
  };
  const text = (shift: SeedShift) => describeShift(shift, shift.place);

  // What happened after the current and the previous week were published
  const log: { week: string; type: ChangeType; summary: string; detail: string; on: string }[] = [];
  const change = (shift: SeedShift, type: ChangeType, on: string, summary: string, detail = '') => {
    if (type !== 'REMOVED') shift.changedAt = at(on);
    log.push({ week: `${shift.location}-${mondayOf(shift.day)}`, type, on, summary, detail });
  };
  const cake = find('kofi-lindgren', '2026-12-23');
  change(cake, 'ADDED', '2026-12-20T17:15', `Added ${text(cake)}`, 'For Kofi Lindgren');
  const tuesday = find('edmund-achterhuis', '2026-12-29');
  change(tuesday, 'OPENED', '2026-12-27T19:10', `Opened ${text(tuesday)}`, 'Hugo Penhallow is off');
  change(
    tuesday,
    'EDITED',
    '2026-12-27T19:22',
    `Changed ${text(tuesday)}`,
    'Edmund Achterhuis instead of open shift',
  );
  const stock = find('esme-tarrant', '2026-12-29');
  change(
    stock,
    'ADDED',
    '2026-12-27T16:05',
    `Added ${text(stock)}`,
    'For Esme Tarrant. Accepted: Not available 14:00–18:00 (language course)',
  );
  const eve = find('salome-wickers', '2026-12-31');
  change(eve, 'EDITED', '2026-12-28T08:40', `Changed ${text(eve)}`, 'Start 08:00 instead of 09:00');

  // An approved swap: each of them already has the other's shift
  const early = find('magnus-ferreira', '2026-12-17');
  const late = find('wilhelmina-drost', '2026-12-17');
  change(
    early,
    'HANDED_OVER',
    '2026-12-14T09:18',
    'Magnus Ferreira and Wilhelmina Drost swapped shifts',
    `${text(early)} for ${text(late)}`,
  );
  late.changedAt = early.changedAt;
  early.who = 'wilhelmina-drost';
  late.who = 'magnus-ferreira';

  const long = find('gareth-osei-lund', '2027-01-07');
  long.breakMin = 15;
  long.note = 'Short break, leaves for the dentist at 20:00';

  const warnings = verify(shifts);

  for (let monday = FIRST_WEEK; monday <= LAST_WEEK; monday = addDays(monday, 7)) {
    for (const place of places) {
      const published = monday <= TODAY || place === 'bridge';
      const publishedAt = published
        ? at(`${addDays(monday, monday > TODAY ? -8 : -10)}T16:${place === 'bridge' ? '42' : '20'}`)
        : null;
      const id = `${place}-${monday}`;
      const own = shifts.filter((s) => s.location === place && mondayOf(s.day) === monday);
      const added = log.filter((entry) => entry.week === id && entry.type === 'ADDED').length;
      await prisma.scheduleWeek.create({
        data: {
          id,
          locationId: place,
          weekStart: toDate(monday),
          status: published ? 'PUBLISHED' : 'DRAFT',
          publishedAt,
          shifts: {
            create: own.map((s) => ({
              id: s.id,
              employeeId: s.who,
              role: s.role,
              day: toDate(s.day),
              startMin: s.startMin,
              endMin: s.endMin,
              breakMin: s.breakMin,
              startsAt: s.startsAt,
              endsAt: s.endsAt,
              rateCents: s.who ? rates.get(s.who) : null,
              note: s.note,
              changedAt: s.changedAt,
            })),
          },
          changes: {
            create: [
              ...(publishedAt
                ? [
                    {
                      type: 'PUBLISHED' as const,
                      summary: `Published with ${own.length - added} shifts`,
                      actorId: 'agnes-brandreth',
                      createdAt: publishedAt,
                    },
                  ]
                : []),
              ...log
                .filter((entry) => entry.week === id)
                .map(({ type, summary, detail, on }) => ({
                  type,
                  summary,
                  detail,
                  actorId: 'agnes-brandreth',
                  createdAt: at(on),
                })),
            ],
          },
        },
      });
    }
  }

  for (const off of TIME_OFF) {
    await prisma.timeOff.create({
      data: {
        employeeId: off.who,
        type: off.type,
        firstDay: toDate(off.first),
        lastDay: toDate(off.last),
        note: off.note,
        status: off.status,
        createdAt: at(off.asked),
        decidedAt: off.decided ? at(off.decided) : null,
        decidedById: off.decided ? 'agnes-brandreth' : null,
        decisionNote: off.answer,
      },
    });
  }

  const swap = async (data: {
    from: string;
    to: string;
    shift: SeedShift;
    wanted?: SeedShift;
    status: SwapStatus;
    note?: string;
    asked: string;
    decided?: string;
    answer?: string;
    byColleague?: boolean;
  }) => {
    if (!names.has(data.from) || !names.has(data.to)) throw new Error('Unknown person in a swap');
    await prisma.swapRequest.create({
      data: {
        requesterId: data.from,
        colleagueId: data.to,
        shiftId: data.shift.id,
        wantedShiftId: data.wanted?.id,
        offered: text(data.shift),
        wanted: data.wanted ? text(data.wanted) : null,
        note: data.note,
        status: data.status,
        createdAt: at(data.asked),
        decidedAt: data.decided ? at(data.decided) : null,
        decidedById: data.decided && !data.byColleague ? 'agnes-brandreth' : null,
        decisionNote: data.answer,
      },
    });
  };
  await swap({
    from: 'wilhelmina-drost',
    to: 'kofi-lindgren',
    shift: find('wilhelmina-drost', '2026-12-31'),
    status: 'AGREED',
    note: 'My train leaves at five',
    asked: '2026-12-26T14:20',
  });
  await swap({
    from: 'juno-aldercott',
    to: 'imogen-castellane',
    shift: find('juno-aldercott', '2027-01-02'),
    wanted: find('imogen-castellane', '2026-12-31'),
    status: 'AGREED',
    asked: '2026-12-27T20:05',
  });
  await swap({
    from: 'priya-vantongeren',
    to: 'thea-birkeland',
    shift: find('priya-vantongeren', '2027-01-02'),
    wanted: find('thea-birkeland', '2027-01-02'),
    status: 'ASKED',
    note: 'Late instead of early on Saturday?',
    asked: '2026-12-28T08:12',
  });
  await swap({
    from: 'otto-breckan',
    to: 'lila-fontenay',
    shift: find('otto-breckan', '2026-12-31'),
    status: 'AGREED',
    note: 'Lila offered to take it',
    asked: '2026-12-19T09:47',
  });
  await swap({
    from: 'duarte-moncrieff',
    to: 'salome-wickers',
    shift: find('duarte-moncrieff', '2026-12-24'),
    status: 'DECLINED',
    asked: '2026-12-16T11:32',
    decided: '2026-12-16T18:09',
    byColleague: true,
    answer: 'Already have plans that day',
  });
  await swap({
    from: 'magnus-ferreira',
    to: 'wilhelmina-drost',
    shift: early,
    wanted: late,
    status: 'APPROVED',
    asked: '2026-12-13T10:55',
    decided: '2026-12-14T09:18',
  });

  const open = shifts.filter((shift) => !shift.who).length;
  console.log(
    `Seeded ${places.length} locations, ${PEOPLE.length} people and ${shifts.length} shifts ` +
      `(${open} open, ${warnings} warnings). Current week starts on ${TODAY}`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
