import type { components } from '../api/generated/schema';
import type { AuthorizedFetch } from '../session/authorizedFetch';
import { errorCodeOf, fieldErrorsOf, isRecord, readJson } from './httpResponse';
import { isStudentMealType } from './studentsService';

export type DiningReport = components['schemas']['DiningReport'];
export type DiningReportDay = components['schemas']['DiningReportDay'];
export type DiningReportDayMealType = components['schemas']['DiningReportDayMealType'];
export type DiningReportDayClass = components['schemas']['DiningReportDayClass'];
export type DiningReportClass = components['schemas']['DiningReportClass'];
export type DiningReportDayStatus = components['schemas']['DiningReportDayStatus'];
export type DiningClassList = components['schemas']['DiningClassList'];
export type DiningClassListStudent = components['schemas']['DiningClassListStudent'];
export type DiningClassMonth = components['schemas']['DiningClassMonth'];
export type DiningClassMonthDay = components['schemas']['DiningClassMonthDay'];
export type DiningClassMonthDayStatus = components['schemas']['DiningClassMonthDayStatus'];
export type DiningClassMonthStudent = components['schemas']['DiningClassMonthStudent'];
type FieldError = components['schemas']['FieldError'];

/** Resultado de pedir el informe de un calendario del comedor, ya interpretado. */
export type DiningReportOutcome =
  | { status: 'loaded'; report: DiningReport }
  /** El servidor rechaza el rango (`400 VALIDATION_ERROR`). */
  | { status: 'validationError'; details: FieldError[] }
  /** El calendario no existe en el colegio (`404`): otro colegio, inexistente o un `id` que no es UUID. */
  | { status: 'notFound' }
  /** El rol de la sesión no es `ADMIN` (`403 FORBIDDEN`). */
  | { status: 'forbidden' }
  | { status: 'unauthenticated' }
  | { status: 'unavailable' };

/**
 * Resultado de pedir los alumnos de una clase en un día del informe (US-COMEDOR-6), ya interpretado. El `404`
 * no distingue calendario, clase ni lista inexistentes (como el servidor).
 */
export type DiningClassListOutcome =
  | { status: 'loaded'; classList: DiningClassList }
  | { status: 'notFound' }
  | { status: 'forbidden' }
  | { status: 'unauthenticated' }
  | { status: 'unavailable' };

/**
 * Resultado de pedir la asistencia de una clase en un mes del informe (US-COMEDOR-13), ya interpretado. El
 * `404` no distingue calendario ni clase inexistentes (como el servidor).
 */
export type DiningClassMonthOutcome =
  | { status: 'loaded'; classMonth: DiningClassMonth }
  | { status: 'notFound' }
  | { status: 'forbidden' }
  | { status: 'unauthenticated' }
  | { status: 'unavailable' };

/** Un rango `AAAA-MM-DD` del informe; sin él, el periodo completo del calendario. */
export interface DiningReportRange {
  from: string;
  to: string;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/u;
const STATUSES: readonly string[] = ['PENDING', 'NO_LIST', 'INCOMPLETE', 'COMPLETE'];
const MONTH_DAY_STATUSES: readonly string[] = ['LISTED', 'NO_LIST', 'PENDING', 'NOT_EXPECTED'];

function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && ISO_DATE.test(value);
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isDayClass(value: unknown): value is DiningReportDayClass {
  return (
    isRecord(value) &&
    typeof value.classId === 'string' &&
    typeof value.className === 'string' &&
    typeof value.courseName === 'string' &&
    typeof value.listed === 'boolean' &&
    isCount(value.attendees) &&
    isCount(value.costCents)
  );
}

/** Los asistentes de un día con un tipo de comida (el de la ficha hoy) o, con `mealType` nulo, sin tipo. */
function isDayMealType(value: unknown): value is DiningReportDayMealType {
  return (
    isRecord(value) &&
    (value.mealType === null || isStudentMealType(value.mealType)) &&
    isCount(value.attendees)
  );
}

function isDay(value: unknown): value is DiningReportDay {
  return (
    isRecord(value) &&
    isIsoDate(value.date) &&
    typeof value.status === 'string' &&
    STATUSES.includes(value.status) &&
    isCount(value.attendees) &&
    isCount(value.priceCents) &&
    isCount(value.costCents) &&
    (value.classes === null || (Array.isArray(value.classes) && value.classes.every(isDayClass))) &&
    // Obligatorio en la respuesta: la lista de un informe de un día o `null` en los demás.
    (value.mealTypes === null ||
      (Array.isArray(value.mealTypes) && value.mealTypes.every(isDayMealType)))
  );
}

function isClass(value: unknown): value is DiningReportClass {
  return (
    isRecord(value) &&
    typeof value.classId === 'string' &&
    typeof value.className === 'string' &&
    typeof value.courseName === 'string' &&
    isCount(value.attendees) &&
    isCount(value.costCents)
  );
}

function isReport(value: unknown): value is DiningReport {
  if (!isRecord(value) || !isRecord(value.calendar) || !isRecord(value.totals)) {
    return false;
  }
  const { calendar, totals } = value;
  return (
    typeof calendar.id === 'string' &&
    typeof calendar.name === 'string' &&
    isIsoDate(calendar.startDate) &&
    isIsoDate(calendar.endDate) &&
    (calendar.archivedAt === null ||
      (typeof calendar.archivedAt === 'string' &&
        !Number.isNaN(Date.parse(calendar.archivedAt)))) &&
    isIsoDate(value.from) &&
    isIsoDate(value.to) &&
    isIsoDate(value.today) &&
    typeof value.upToToday === 'boolean' &&
    Array.isArray(value.days) &&
    value.days.every(isDay) &&
    Array.isArray(value.classes) &&
    value.classes.every(isClass) &&
    isCount(totals.attendees) &&
    isCount(totals.costCents) &&
    isCount(totals.daysWithoutList) &&
    isCount(totals.incompleteDays) &&
    isCount(totals.pendingDays)
  );
}

function isNullableText(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isClassListStudent(value: unknown): value is DiningClassListStudent {
  return (
    isRecord(value) &&
    typeof value.studentId === 'string' &&
    typeof value.deleted === 'boolean' &&
    isNullableText(value.lastName) &&
    isNullableText(value.firstName) &&
    (value.mealType === null || isStudentMealType(value.mealType)) &&
    isNullableText(value.observations) &&
    typeof value.added === 'boolean'
  );
}

function isClassList(value: unknown): value is DiningClassList {
  return (
    isRecord(value) &&
    typeof value.calendarId === 'string' &&
    isIsoDate(value.date) &&
    typeof value.classId === 'string' &&
    typeof value.className === 'string' &&
    typeof value.courseName === 'string' &&
    isCount(value.attendees) &&
    Array.isArray(value.students) &&
    value.students.every(isClassListStudent)
  );
}

function isMonthDay(value: unknown): value is DiningClassMonthDay {
  return (
    isRecord(value) &&
    isIsoDate(value.date) &&
    typeof value.status === 'string' &&
    MONTH_DAY_STATUSES.includes(value.status) &&
    isCount(value.attendees)
  );
}

function isMonthStudent(value: unknown): value is DiningClassMonthStudent {
  return (
    isRecord(value) &&
    typeof value.studentId === 'string' &&
    typeof value.deleted === 'boolean' &&
    isNullableText(value.lastName) &&
    isNullableText(value.firstName) &&
    (value.mealType === null || isStudentMealType(value.mealType)) &&
    Array.isArray(value.attendedDates) &&
    value.attendedDates.every(isIsoDate)
  );
}

function isClassMonth(value: unknown): value is DiningClassMonth {
  return (
    isRecord(value) &&
    typeof value.calendarId === 'string' &&
    typeof value.month === 'string' &&
    isIsoDate(value.from) &&
    isIsoDate(value.to) &&
    typeof value.classId === 'string' &&
    typeof value.className === 'string' &&
    typeof value.courseName === 'string' &&
    isCount(value.attendees) &&
    Array.isArray(value.days) &&
    value.days.every(isMonthDay) &&
    Array.isArray(value.students) &&
    value.students.every(isMonthStudent)
  );
}

async function interpretClassMonth(response: Response): Promise<DiningClassMonthOutcome> {
  const body = await readJson(response);
  if (response.status === 200) {
    const classMonth = isRecord(body) && isRecord(body.data) ? body.data.classMonth : undefined;
    return isClassMonth(classMonth) ? { status: 'loaded', classMonth } : { status: 'unavailable' };
  }
  if (response.status === 404) {
    return { status: 'notFound' };
  }
  if (response.status === 401) {
    return { status: 'unauthenticated' };
  }
  if (response.status === 403 && errorCodeOf(body) === 'FORBIDDEN') {
    return { status: 'forbidden' };
  }
  return { status: 'unavailable' };
}

async function interpretClassList(response: Response): Promise<DiningClassListOutcome> {
  const body = await readJson(response);
  if (response.status === 200) {
    const classList = isRecord(body) && isRecord(body.data) ? body.data.classList : undefined;
    return isClassList(classList) ? { status: 'loaded', classList } : { status: 'unavailable' };
  }
  if (response.status === 404) {
    return { status: 'notFound' };
  }
  if (response.status === 401) {
    return { status: 'unauthenticated' };
  }
  if (response.status === 403 && errorCodeOf(body) === 'FORBIDDEN') {
    return { status: 'forbidden' };
  }
  return { status: 'unavailable' };
}

async function interpret(response: Response): Promise<DiningReportOutcome> {
  const body = await readJson(response);
  const code = errorCodeOf(body);
  if (response.status === 200) {
    const report = isRecord(body) && isRecord(body.data) ? body.data.report : undefined;
    return isReport(report) ? { status: 'loaded', report } : { status: 'unavailable' };
  }
  if (response.status === 400 && code === 'VALIDATION_ERROR') {
    const details = fieldErrorsOf(body);
    return details ? { status: 'validationError', details } : { status: 'unavailable' };
  }
  if (response.status === 404) {
    return { status: 'notFound' };
  }
  if (response.status === 401) {
    return { status: 'unauthenticated' };
  }
  if (response.status === 403 && code === 'FORBIDDEN') {
    return { status: 'forbidden' };
  }
  return { status: 'unavailable' };
}

export const diningReportsService = {
  /**
   * Pide el informe con `GET /api/dining/calendars/{id}/report` (solo `ADMIN`): con `range`, ese rango; sin él,
   * el periodo completo. El `id` se codifica. Nunca rechaza.
   */
  async get(
    authorizedFetch: AuthorizedFetch,
    calendarId: string,
    range?: DiningReportRange,
  ): Promise<DiningReportOutcome> {
    const query = range
      ? `?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`
      : '';
    try {
      return await interpret(
        await authorizedFetch(
          `/api/dining/calendars/${encodeURIComponent(calendarId)}/report${query}`,
        ),
      );
    } catch {
      return { status: 'unavailable' };
    }
  },

  /**
   * Pide los alumnos de una clase en un día con
   * `GET /api/dining/calendars/{id}/report/classes/{classId}/days/{date}/students` (solo `ADMIN`; datos de
   * menores, que el servidor no cachea ni registra). Los identificadores se codifican. Nunca rechaza.
   */
  async getClassList(
    authorizedFetch: AuthorizedFetch,
    calendarId: string,
    classId: string,
    date: string,
  ): Promise<DiningClassListOutcome> {
    try {
      return await interpretClassList(
        await authorizedFetch(
          `/api/dining/calendars/${encodeURIComponent(calendarId)}/report/classes/${encodeURIComponent(classId)}/days/${encodeURIComponent(date)}/students`,
        ),
      );
    } catch {
      return { status: 'unavailable' };
    }
  },

  /**
   * Pide la asistencia de una clase en un mes con
   * `GET /api/dining/calendars/{id}/report/classes/{classId}/months/{month}` (solo `ADMIN`, `month` en
   * `AAAA-MM`; datos de menores, que el servidor no cachea ni registra). Los identificadores se codifican.
   * Nunca rechaza.
   */
  async getClassMonth(
    authorizedFetch: AuthorizedFetch,
    calendarId: string,
    classId: string,
    month: string,
  ): Promise<DiningClassMonthOutcome> {
    try {
      return await interpretClassMonth(
        await authorizedFetch(
          `/api/dining/calendars/${encodeURIComponent(calendarId)}/report/classes/${encodeURIComponent(classId)}/months/${encodeURIComponent(month)}`,
        ),
      );
    } catch {
      return { status: 'unavailable' };
    }
  },
};
