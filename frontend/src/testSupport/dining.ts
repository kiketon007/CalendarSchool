import type { Course } from '../services/coursesService';
import type { DiningAttendance } from '../services/diningAttendanceService';
import type { DiningCalendar, DiningCalendarSummary } from '../services/diningCalendarsService';
import type {
  DiningClassList,
  DiningClassMonth,
  DiningReport,
} from '../services/diningReportsService';
import type { SessionData } from '../services/sessionService';

/**
 * Una sesión autenticada del rol dado, para montar las páginas dentro de `SessionProvider`, con la clase por
 * defecto del usuario si se indica.
 */
export function sessionOf(
  role: 'ADMIN' | 'MEMBER',
  defaultClassId: string | null = null,
): SessionData {
  return {
    session: { accessToken: 'signed.access.token', expiresIn: 900 },
    user: {
      id: '0192f5a0-0000-7000-8000-0000000000a1',
      email: 'jose.garcia@example.com',
      firstName: 'José María',
      lastName: 'García-López',
      role,
      defaultClassId,
    },
    school: { id: '0192f5a0-0000-7000-8000-000000000001', name: 'CEIP Lluís Vives' },
  };
}

export const ACTIVE_ID = '0192f5a0-0000-7000-8000-000000000d01';
export const ARCHIVED_ID = '0192f5a0-0000-7000-8000-000000000d02';

/** El calendario vigente «2026-2027»: del 8 de septiembre de 2026 al 22 de junio de 2027. */
export const activeCalendar: DiningCalendar = {
  id: ACTIVE_ID,
  name: '2026-2027',
  startDate: '2026-09-08',
  endDate: '2027-06-22',
  archivedAt: null,
  closedDays: ['2026-10-12'],
  daysWithoutList: [],
  prices: [
    { effectiveFrom: '2026-09-08', priceCents: 650 },
    { effectiveFrom: '2027-01-12', priceCents: 700 },
  ],
};

/** El calendario archivado «2025-2026». */
export const archivedCalendar: DiningCalendar = {
  id: ARCHIVED_ID,
  name: '2025-2026',
  startDate: '2025-09-08',
  endDate: '2026-06-19',
  archivedAt: '2026-07-01T08:00:00.000Z',
  closedDays: ['2025-12-24'],
  daysWithoutList: [],
  prices: [{ effectiveFrom: '2025-09-08', priceCents: 600 }],
};

/** El resumen de un calendario, sin sus días ni sus precios, como lo devuelve el listado. */
export function summaryOf(calendar: DiningCalendar): DiningCalendarSummary {
  const { id, name, startDate, endDate, archivedAt } = calendar;
  return { id, name, startDate, endDate, archivedAt };
}

export const CLASS_A_ID = '0192f5a0-0000-7000-8000-0000000000e1';
export const CLASS_B_ID = '0192f5a0-0000-7000-8000-0000000000e2';
export const ANA_ID = '0192f5a0-0000-7000-8000-0000000000b1';
export const LUIS_ID = '0192f5a0-0000-7000-8000-0000000000b2';
export const PABLO_ID = '0192f5a0-0000-7000-8000-0000000000b3';
export const MEAL_TYPE_ID = '0192f5a0-0000-7000-8000-0000000000f1';

const schoolClass = (id: string, name: string): Course['classes'][number] => ({
  id,
  name,
  tutor: null,
  studentCount: 0,
  assignmentCount: 0,
});

/** «1º Primaria» con las clases A y B y «2º Primaria» sin clases. */
export const courses: Course[] = [
  {
    id: '0192f5a0-0000-7000-8000-0000000000d1',
    name: '1º Primaria',
    createdAt: '2026-10-19T09:30:00.000Z',
    studentCount: 0,
    classes: [schoolClass(CLASS_A_ID, 'A'), schoolClass(CLASS_B_ID, 'B')],
  },
  {
    id: '0192f5a0-0000-7000-8000-0000000000d2',
    name: '2º Primaria',
    createdAt: '2026-10-19T09:31:00.000Z',
    studentCount: 0,
    classes: [],
  },
];

/** Tipo «Sin gluten» (naranja) del catálogo: el de Ana. */
export const GLUTEN_FREE = {
  id: '0192f5a0-0000-7000-8000-0000000000f1',
  name: 'Sin gluten',
  color: 'orange',
} as const;

/** Tipo «Vegetariana» (azul) del catálogo: el de Pablo, que no tiene comedor. */
export const VEGETARIAN = {
  id: '0192f5a0-0000-7000-8000-0000000000f2',
  name: 'Vegetariana',
  color: 'blue',
} as const;

/**
 * El panel de hoy de «1º Primaria · A»: dos alumnos de comedor (Ana, con «Sin gluten»; Luis, sin tipo) y Pablo,
 * sin comedor y con «Vegetariana», por añadir.
 */
export function attendanceOf(overrides: Partial<DiningAttendance> = {}): DiningAttendance {
  return {
    date: '2026-11-10',
    status: 'OPEN',
    class: { id: CLASS_A_ID, name: 'A' },
    course: { id: '0192f5a0-0000-7000-8000-0000000000d1', name: '1º Primaria' },
    listSaved: false,
    savedAt: null,
    students: [
      {
        id: LUIS_ID,
        firstName: 'Luis',
        lastName: 'Abad',
        mealType: null,
        attended: false,
        added: false,
      },
      {
        id: ANA_ID,
        firstName: 'Ana',
        lastName: 'Zapata',
        mealType: GLUTEN_FREE,
        attended: false,
        added: false,
      },
    ],
    addableStudents: [{ id: PABLO_ID, firstName: 'Pablo', lastName: 'Mora', mealType: VEGETARIAN }],
    ...overrides,
  };
}

/** Un informe de «1º Primaria · A» y «B» del 9 al 13 de noviembre de 2026 (hoy es el 12), con un día sin lista. */
export function reportOf(overrides: Partial<DiningReport> = {}): DiningReport {
  return {
    calendar: {
      id: ACTIVE_ID,
      name: '2026-2027',
      startDate: '2026-09-08',
      endDate: '2027-06-22',
      archivedAt: null,
    },
    from: '2026-11-09',
    to: '2026-11-13',
    today: '2026-11-12',
    upToToday: true,
    days: [
      {
        date: '2026-11-09',
        status: 'COMPLETE',
        attendees: 18,
        priceCents: 650,
        costCents: 11700,
        classes: null,
        mealTypes: null,
      },
      {
        date: '2026-11-10',
        status: 'INCOMPLETE',
        attendees: 5,
        priceCents: 700,
        costCents: 3500,
        classes: null,
        mealTypes: null,
      },
      {
        date: '2026-11-11',
        status: 'NO_LIST',
        attendees: 0,
        priceCents: 700,
        costCents: 0,
        classes: null,
        mealTypes: null,
      },
      {
        date: '2026-11-12',
        status: 'PENDING',
        attendees: 4,
        priceCents: 700,
        costCents: 2800,
        classes: null,
        mealTypes: null,
      },
      {
        date: '2026-11-13',
        status: 'PENDING',
        attendees: 0,
        priceCents: 700,
        costCents: 0,
        classes: null,
        mealTypes: null,
      },
    ],
    classes: [
      {
        classId: CLASS_A_ID,
        className: 'A',
        courseName: '1º Primaria',
        attendees: 17,
        costCents: 11300,
      },
      {
        classId: CLASS_B_ID,
        className: 'B',
        courseName: '1º Primaria',
        attendees: 10,
        costCents: 6700,
      },
    ],
    totals: {
      attendees: 27,
      costCents: 18000,
      daysWithoutList: 1,
      incompleteDays: 1,
      pendingDays: 2,
    },
    ...overrides,
  };
}

/** Los alumnos de «1º Primaria · A» del 9 de noviembre de 2026: Ana (con beca), Luis (añadido) y uno borrado al final. */
export function classListOf(overrides: Partial<DiningClassList> = {}): DiningClassList {
  return {
    calendarId: ACTIVE_ID,
    date: '2026-11-09',
    classId: CLASS_A_ID,
    className: 'A',
    courseName: '1º Primaria',
    attendees: 3,
    students: [
      {
        studentId: '0192f5a0-0000-7000-8000-0000000000b2',
        deleted: false,
        lastName: 'Abad',
        firstName: 'Luis',
        mealType: null,
        observations: null,
        added: true,
      },
      {
        studentId: ANA_ID,
        deleted: false,
        lastName: 'García López',
        firstName: 'Ana',
        mealType: { id: MEAL_TYPE_ID, name: 'Sin gluten', color: 'orange' },
        observations: 'Alergia a las nueces',
        added: false,
      },
      {
        studentId: '0192f5a0-0000-7000-8000-0000000000b9',
        deleted: true,
        lastName: null,
        firstName: null,
        mealType: null,
        observations: null,
        added: false,
      },
    ],
    ...overrides,
  };
}

/**
 * La asistencia de «1º Primaria · A» en noviembre de 2026 (hoy es el 12): un día anterior a la creación de la
 * clase, dos con lista, uno sin lista y dos pendientes; Luis (sin tipo), Ana («Sin gluten») y uno borrado.
 */
export function classMonthOf(overrides: Partial<DiningClassMonth> = {}): DiningClassMonth {
  return {
    calendarId: ACTIVE_ID,
    month: '2026-11',
    from: '2026-11-01',
    to: '2026-11-30',
    classId: CLASS_A_ID,
    className: 'A',
    courseName: '1º Primaria',
    attendees: 5,
    days: [
      { date: '2026-11-06', status: 'NOT_EXPECTED', attendees: 0 },
      { date: '2026-11-09', status: 'LISTED', attendees: 3 },
      { date: '2026-11-10', status: 'LISTED', attendees: 2 },
      { date: '2026-11-11', status: 'NO_LIST', attendees: 0 },
      { date: '2026-11-12', status: 'PENDING', attendees: 0 },
      { date: '2026-11-13', status: 'PENDING', attendees: 0 },
    ],
    students: [
      {
        studentId: LUIS_ID,
        deleted: false,
        lastName: 'Abad',
        firstName: 'Luis',
        mealType: null,
        attendedDates: ['2026-11-09', '2026-11-10'],
      },
      {
        studentId: ANA_ID,
        deleted: false,
        lastName: 'García López',
        firstName: 'Ana',
        mealType: { id: MEAL_TYPE_ID, name: 'Sin gluten', color: 'orange' },
        attendedDates: ['2026-11-09', '2026-11-10'],
      },
      {
        studentId: '0192f5a0-0000-7000-8000-0000000000b9',
        deleted: true,
        lastName: null,
        firstName: null,
        mealType: null,
        attendedDates: ['2026-11-09'],
      },
    ],
    ...overrides,
  };
}

/**
 * El informe del calendario completo (hoy es el 12 de noviembre de 2026): octubre completo (2 días), noviembre
 * con un día completo, uno incompleto, uno sin lista y dos pendientes (hoy y mañana) y enero, futuro (2 días).
 */
export function calendarReportOf(overrides: Partial<DiningReport> = {}): DiningReport {
  const base = reportOf();
  const day = (
    date: string,
    status: DiningReport['days'][number]['status'],
    attendees: number,
    costCents: number,
  ) => ({
    date,
    status,
    attendees,
    priceCents: 650,
    costCents,
    classes: null,
    mealTypes: null,
  });
  return {
    ...base,
    from: '2026-09-08',
    to: '2027-06-22',
    days: [
      day('2026-10-05', 'COMPLETE', 10, 6500),
      day('2026-10-06', 'COMPLETE', 12, 7800),
      ...base.days,
      day('2027-01-11', 'PENDING', 0, 0),
      day('2027-01-12', 'PENDING', 0, 0),
    ],
    totals: {
      attendees: 49,
      costCents: 32300,
      daysWithoutList: 1,
      incompleteDays: 1,
      pendingDays: 4,
    },
    ...overrides,
  };
}
