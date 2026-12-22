import type { components } from '../api/generated/schema';
import type { AuthorizedFetch } from '../session/authorizedFetch';
import { errorCodeOf, fieldErrorsOf, isRecord, readJson } from './httpResponse';
import { isStudentMealType } from './studentsService';

export type DiningDayStatus = components['schemas']['DiningDayStatus'];
export type DiningToday = components['schemas']['DiningToday'];
export type DiningAttendance = components['schemas']['DiningAttendance'];
export type DiningAttendanceStudent = components['schemas']['DiningAttendanceStudent'];
export type DiningAddableStudent = components['schemas']['DiningAddableStudent'];
export type SaveDiningAttendanceInput = components['schemas']['SaveDiningAttendanceRequest'];
type FieldError = components['schemas']['FieldError'];

/** Los estados que comparten todas las operaciones: sesión y rol. */
type CommonFailure =
  | { status: 'unauthenticated' }
  /** Un `MEMBER` pidió un día que no es hoy (`403 FORBIDDEN`). */
  | { status: 'forbidden' }
  | { status: 'unavailable' };

/** Resultado de preguntar si hoy hay comedor. */
export type DiningTodayOutcome = { status: 'loaded'; today: DiningToday } | CommonFailure;

/** Resultado de pedir el panel de asistencia de una clase en un día. */
export type DiningAttendanceOutcome =
  | { status: 'loaded'; attendance: DiningAttendance }
  /** La clase no existe en el colegio (`404`): otro colegio, inexistente o un `id` que no es UUID. */
  | { status: 'notFound' }
  | CommonFailure;

/** Resultado de guardar la lista de asistencia. */
export type SaveDiningAttendanceOutcome =
  | { status: 'saved'; attendance: DiningAttendance }
  /** El servidor rechaza alumnos concretos (`400 VALIDATION_ERROR`). */
  | { status: 'validationError'; details: FieldError[] }
  /** El día no admite lista (`409 DINING_DAY_NOT_OPEN`). */
  | { status: 'notOpen' }
  | { status: 'notFound' }
  | CommonFailure;

const STATUSES: readonly string[] = [
  'OPEN',
  'WEEKEND',
  'CLOSED',
  'FUTURE',
  'OUTSIDE_PERIOD',
  'NO_ACTIVE_CALENDAR',
];

/** Una fecha `AAAA-MM-DD`. */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/u;

function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && ISO_DATE.test(value);
}

function isStatus(value: unknown): value is DiningDayStatus {
  return typeof value === 'string' && STATUSES.includes(value);
}

function isReference(value: unknown): boolean {
  return isRecord(value) && typeof value.id === 'string' && typeof value.name === 'string';
}

/** El tipo de comida de la ficha (US-COMEDOR-9) es obligatorio en la respuesta: un objeto válido o `null`. */
function isMealTypeOrNull(value: unknown): boolean {
  return value === null || isStudentMealType(value);
}

function isStudent(value: unknown): value is DiningAttendanceStudent {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.firstName === 'string' &&
    typeof value.lastName === 'string' &&
    isMealTypeOrNull(value.mealType) &&
    typeof value.attended === 'boolean' &&
    typeof value.added === 'boolean'
  );
}

function isAddable(value: unknown): value is DiningAddableStudent {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.firstName === 'string' &&
    typeof value.lastName === 'string' &&
    isMealTypeOrNull(value.mealType)
  );
}

function isAttendance(value: unknown): value is DiningAttendance {
  return (
    isRecord(value) &&
    isIsoDate(value.date) &&
    isStatus(value.status) &&
    isReference(value.class) &&
    isReference(value.course) &&
    typeof value.listSaved === 'boolean' &&
    (value.savedAt === null ||
      (typeof value.savedAt === 'string' && !Number.isNaN(Date.parse(value.savedAt)))) &&
    Array.isArray(value.students) &&
    value.students.every(isStudent) &&
    Array.isArray(value.addableStudents) &&
    value.addableStudents.every(isAddable)
  );
}

function attendanceOf(body: unknown): DiningAttendance | undefined {
  const attendance = isRecord(body) && isRecord(body.data) ? body.data.attendance : undefined;
  return isAttendance(attendance) ? attendance : undefined;
}

function commonFailure(response: Response, code: unknown): CommonFailure {
  if (response.status === 401) {
    return { status: 'unauthenticated' };
  }
  if (response.status === 403 && code === 'FORBIDDEN') {
    return { status: 'forbidden' };
  }
  return { status: 'unavailable' };
}

async function interpretToday(response: Response): Promise<DiningTodayOutcome> {
  const body = await readJson(response);
  if (response.status === 200) {
    const today = isRecord(body) && isRecord(body.data) ? body.data.today : undefined;
    return isRecord(today) &&
      isIsoDate(today.date) &&
      isStatus(today.status) &&
      typeof today.attendees === 'number' &&
      Number.isInteger(today.attendees) &&
      today.attendees >= 0
      ? {
          status: 'loaded',
          today: { date: today.date, status: today.status, attendees: today.attendees },
        }
      : { status: 'unavailable' };
  }
  return commonFailure(response, errorCodeOf(body));
}

async function interpretPanel(response: Response): Promise<DiningAttendanceOutcome> {
  const body = await readJson(response);
  if (response.status === 200) {
    const attendance = attendanceOf(body);
    return attendance ? { status: 'loaded', attendance } : { status: 'unavailable' };
  }
  if (response.status === 404) {
    return { status: 'notFound' };
  }
  return commonFailure(response, errorCodeOf(body));
}

async function interpretSave(response: Response): Promise<SaveDiningAttendanceOutcome> {
  const body = await readJson(response);
  const code = errorCodeOf(body);
  if (response.status === 200) {
    const attendance = attendanceOf(body);
    return attendance ? { status: 'saved', attendance } : { status: 'unavailable' };
  }
  if (response.status === 400 && code === 'VALIDATION_ERROR') {
    const details = fieldErrorsOf(body);
    return details ? { status: 'validationError', details } : { status: 'unavailable' };
  }
  if (response.status === 409 && code === 'DINING_DAY_NOT_OPEN') {
    return { status: 'notOpen' };
  }
  if (response.status === 404) {
    return { status: 'notFound' };
  }
  return commonFailure(response, code);
}

const BASE = '/api/dining';

function panelUrl(classId: string, date: string): string {
  return `${BASE}/attendance/classes/${encodeURIComponent(classId)}/days/${encodeURIComponent(date)}`;
}

export const diningAttendanceService = {
  /** Pregunta si hoy hay comedor con `GET /api/dining/today` (los dos roles). Nunca rechaza. */
  async today(authorizedFetch: AuthorizedFetch): Promise<DiningTodayOutcome> {
    try {
      return await interpretToday(await authorizedFetch(`${BASE}/today`));
    } catch {
      return { status: 'unavailable' };
    }
  },

  /** Pide el panel de una clase en un día; el `id` y la fecha se codifican. Nunca rechaza. */
  async getPanel(
    authorizedFetch: AuthorizedFetch,
    classId: string,
    date: string,
  ): Promise<DiningAttendanceOutcome> {
    try {
      return await interpretPanel(await authorizedFetch(panelUrl(classId, date)));
    } catch {
      return { status: 'unavailable' };
    }
  },

  /**
   * Guarda la lista con `PUT` del mismo camino: solo los alumnos que cambian y los añadidos que se quitan.
   * Nunca rechaza.
   */
  async save(
    authorizedFetch: AuthorizedFetch,
    classId: string,
    date: string,
    { changes = [], removals = [] }: SaveDiningAttendanceInput,
  ): Promise<SaveDiningAttendanceOutcome> {
    try {
      return await interpretSave(
        await authorizedFetch(panelUrl(classId, date), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ changes, removals }),
        }),
      );
    } catch {
      return { status: 'unavailable' };
    }
  },
};
