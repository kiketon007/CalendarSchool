import type { Course } from '../services/coursesService';
import type { DiningAttendance } from '../services/diningAttendanceService';
import type { DiningCalendar, DiningCalendarSummary } from '../services/diningCalendarsService';
import type { SessionData } from '../services/sessionService';

/** Una sesión autenticada del rol dado, para montar las páginas dentro de `SessionProvider`. */
export function sessionOf(role: 'ADMIN' | 'MEMBER'): SessionData {
  return {
    session: { accessToken: 'signed.access.token', expiresIn: 900 },
    user: {
      id: '0192f5a0-0000-7000-8000-0000000000a1',
      email: 'jose.garcia@example.com',
      firstName: 'José María',
      lastName: 'García-López',
      role,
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

/** El panel de hoy de «1º Primaria · A»: dos alumnos de comedor (Ana con beca) y Pablo por añadir. */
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
        scholarship: false,
        attended: false,
        added: false,
      },
      {
        id: ANA_ID,
        firstName: 'Ana',
        lastName: 'Zapata',
        scholarship: true,
        attended: false,
        added: false,
      },
    ],
    addableStudents: [{ id: PABLO_ID, firstName: 'Pablo', lastName: 'Mora' }],
    ...overrides,
  };
}
