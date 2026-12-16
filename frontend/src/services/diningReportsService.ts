import type { components } from '../api/generated/schema';
import type { AuthorizedFetch } from '../session/authorizedFetch';
import { errorCodeOf, fieldErrorsOf, isRecord, readJson } from './httpResponse';

export type DiningReport = components['schemas']['DiningReport'];
export type DiningReportDay = components['schemas']['DiningReportDay'];
export type DiningReportDayClass = components['schemas']['DiningReportDayClass'];
export type DiningReportClass = components['schemas']['DiningReportClass'];
export type DiningReportDayStatus = components['schemas']['DiningReportDayStatus'];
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

/** Un rango `AAAA-MM-DD` del informe; sin él, el periodo completo del calendario. */
export interface DiningReportRange {
  from: string;
  to: string;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/u;
const STATUSES: readonly string[] = ['PENDING', 'NO_LIST', 'INCOMPLETE', 'COMPLETE'];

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

function isDay(value: unknown): value is DiningReportDay {
  return (
    isRecord(value) &&
    isIsoDate(value.date) &&
    typeof value.status === 'string' &&
    STATUSES.includes(value.status) &&
    isCount(value.attendees) &&
    isCount(value.priceCents) &&
    isCount(value.costCents) &&
    (value.classes === null || (Array.isArray(value.classes) && value.classes.every(isDayClass)))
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
};
