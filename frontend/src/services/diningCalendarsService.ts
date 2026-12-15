import type { components } from '../api/generated/schema';
import type { AuthorizedFetch } from '../session/authorizedFetch';
import { errorCodeOf, fieldErrorsOf, isRecord, readJson } from './httpResponse';

export type DiningCalendar = components['schemas']['DiningCalendar'];
export type DiningCalendarSummary = components['schemas']['DiningCalendarSummary'];
export type DiningPrice = components['schemas']['DiningPrice'];
type FieldError = components['schemas']['FieldError'];

/** Resultado de pedir la lista de calendarios del comedor, ya interpretado. */
export type DiningCalendarsOutcome =
  | { status: 'loaded'; calendars: DiningCalendarSummary[] }
  /** El rol de la sesión no es `ADMIN` (`403 FORBIDDEN`). */
  | { status: 'forbidden' }
  /** La sesión ya no es válida (tras haber intentado renovarla). */
  | { status: 'unauthenticated' }
  | { status: 'unavailable' };

/** Resultado de pedir un calendario del comedor por su `id`. */
export type DiningCalendarOutcome =
  | { status: 'loaded'; calendar: DiningCalendar }
  /** No existe en el colegio (`404`): otro colegio, inexistente o un `id` que no es UUID. */
  | { status: 'notFound' }
  | { status: 'forbidden' }
  | { status: 'unauthenticated' }
  | { status: 'unavailable' };

/** Resultado de crear el calendario del comedor. */
export type CreateDiningCalendarOutcome =
  | { status: 'created'; calendar: DiningCalendar }
  /** El servidor rechaza campos concretos (`400 VALIDATION_ERROR`). */
  | { status: 'validationError'; details: FieldError[] }
  /** El nombre ya lo usa otro calendario del comedor del colegio (`409 DINING_CALENDAR_ALREADY_EXISTS`). */
  | { status: 'alreadyExists' }
  /** El colegio ya tiene un calendario vigente (`409 DINING_CALENDAR_ALREADY_ACTIVE`). */
  | { status: 'alreadyActive' }
  | { status: 'forbidden' }
  | { status: 'unauthenticated' }
  | { status: 'unavailable' };

/** Resultado de una escritura sobre un calendario existente (editar, días, precio, archivar). */
export type UpdateDiningCalendarOutcome =
  | { status: 'updated'; calendar: DiningCalendar }
  | { status: 'validationError'; details: FieldError[] }
  /** Otro calendario ya usa ese nombre (`409 DINING_CALENDAR_ALREADY_EXISTS`); solo al editar. */
  | { status: 'alreadyExists' }
  /** El calendario está archivado y es de solo lectura (`409 DINING_CALENDAR_ARCHIVED`). */
  | { status: 'archived' }
  /** Archivar con días de comedor pasados sin lista y sin confirmarlo (`409 DINING_CALENDAR_DAYS_WITHOUT_LIST`). */
  | { status: 'daysWithoutList' }
  | { status: 'notFound' }
  | { status: 'forbidden' }
  | { status: 'unauthenticated' }
  | { status: 'unavailable' };

/** Datos del alta ya listos para enviar: fechas `AAAA-MM-DD` y el precio en céntimos. */
export interface CreateDiningCalendarInput {
  name: string;
  startDate: string;
  endDate: string;
  priceCents: number;
}

/** Cambios de la ficha: solo se envía lo que hay. */
export type UpdateDiningCalendarInput = Partial<Omit<CreateDiningCalendarInput, 'priceCents'>>;

/** Una fecha `AAAA-MM-DD`. */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/u;

function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && ISO_DATE.test(value);
}

function isSummary(value: unknown): value is DiningCalendarSummary {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    isIsoDate(value.startDate) &&
    isIsoDate(value.endDate) &&
    (value.archivedAt === null ||
      (typeof value.archivedAt === 'string' && !Number.isNaN(Date.parse(value.archivedAt))))
  );
}

function isPrice(value: unknown): value is DiningPrice {
  return (
    isRecord(value) &&
    isIsoDate(value.effectiveFrom) &&
    typeof value.priceCents === 'number' &&
    Number.isInteger(value.priceCents) &&
    value.priceCents >= 0 &&
    value.priceCents <= 9999
  );
}

function isCalendar(value: unknown): value is DiningCalendar {
  if (!isSummary(value)) {
    return false;
  }
  const { closedDays, prices, daysWithoutList } = value as unknown as Record<string, unknown>;
  return (
    Array.isArray(closedDays) &&
    closedDays.every(isIsoDate) &&
    Array.isArray(daysWithoutList) &&
    daysWithoutList.every(isIsoDate) &&
    Array.isArray(prices) &&
    prices.length > 0 &&
    prices.every(isPrice)
  );
}

function calendarOf(body: unknown): DiningCalendar | undefined {
  const calendar = isRecord(body) && isRecord(body.data) ? body.data.calendar : undefined;
  return isCalendar(calendar) ? calendar : undefined;
}

/** Los estados que comparten todas las operaciones: sesión y rol. */
function commonFailure(response: Response, code: unknown) {
  if (response.status === 401) {
    return { status: 'unauthenticated' } as const;
  }
  if (response.status === 403 && code === 'FORBIDDEN') {
    return { status: 'forbidden' } as const;
  }
  return undefined;
}

async function interpretList(response: Response): Promise<DiningCalendarsOutcome> {
  const body = await readJson(response);
  if (response.status === 200) {
    const calendars = isRecord(body) && isRecord(body.data) ? body.data.calendars : undefined;
    return Array.isArray(calendars) && calendars.every(isSummary)
      ? { status: 'loaded', calendars }
      : { status: 'unavailable' };
  }
  return commonFailure(response, errorCodeOf(body)) ?? { status: 'unavailable' };
}

async function interpretGet(response: Response): Promise<DiningCalendarOutcome> {
  const body = await readJson(response);
  if (response.status === 200) {
    const calendar = calendarOf(body);
    return calendar ? { status: 'loaded', calendar } : { status: 'unavailable' };
  }
  if (response.status === 404) {
    return { status: 'notFound' };
  }
  return commonFailure(response, errorCodeOf(body)) ?? { status: 'unavailable' };
}

async function interpretCreate(response: Response): Promise<CreateDiningCalendarOutcome> {
  const body = await readJson(response);
  const code = errorCodeOf(body);
  if (response.status === 201) {
    const calendar = calendarOf(body);
    return calendar ? { status: 'created', calendar } : { status: 'unavailable' };
  }
  if (response.status === 400 && code === 'VALIDATION_ERROR') {
    const details = fieldErrorsOf(body);
    return details ? { status: 'validationError', details } : { status: 'unavailable' };
  }
  if (response.status === 409 && code === 'DINING_CALENDAR_ALREADY_EXISTS') {
    return { status: 'alreadyExists' };
  }
  if (response.status === 409 && code === 'DINING_CALENDAR_ALREADY_ACTIVE') {
    return { status: 'alreadyActive' };
  }
  return commonFailure(response, code) ?? { status: 'unavailable' };
}

async function interpretUpdate(response: Response): Promise<UpdateDiningCalendarOutcome> {
  const body = await readJson(response);
  const code = errorCodeOf(body);
  if (response.status === 200) {
    const calendar = calendarOf(body);
    return calendar ? { status: 'updated', calendar } : { status: 'unavailable' };
  }
  if (response.status === 400 && code === 'VALIDATION_ERROR') {
    const details = fieldErrorsOf(body);
    return details ? { status: 'validationError', details } : { status: 'unavailable' };
  }
  if (response.status === 404) {
    return { status: 'notFound' };
  }
  if (response.status === 409 && code === 'DINING_CALENDAR_ARCHIVED') {
    return { status: 'archived' };
  }
  if (response.status === 409 && code === 'DINING_CALENDAR_ALREADY_EXISTS') {
    return { status: 'alreadyExists' };
  }
  if (response.status === 409 && code === 'DINING_CALENDAR_DAYS_WITHOUT_LIST') {
    return { status: 'daysWithoutList' };
  }
  return commonFailure(response, code) ?? { status: 'unavailable' };
}

const BASE = '/api/dining/calendars';
const JSON_HEADERS = { 'Content-Type': 'application/json' };

/** Una escritura con cuerpo JSON sobre `/api/dining/calendars/{id}{suffix}`; el `id` se codifica. */
async function write(
  authorizedFetch: AuthorizedFetch,
  method: 'PATCH' | 'PUT' | 'POST',
  id: string,
  suffix: string,
  body?: unknown,
): Promise<UpdateDiningCalendarOutcome> {
  try {
    return await interpretUpdate(
      await authorizedFetch(`${BASE}/${encodeURIComponent(id)}${suffix}`, {
        method,
        ...(body === undefined ? {} : { headers: JSON_HEADERS, body: JSON.stringify(body) }),
      }),
    );
  } catch {
    return { status: 'unavailable' };
  }
}

export const diningCalendarsService = {
  /** Lista los calendarios con `GET /api/dining/calendars` (solo `ADMIN`). Nunca rechaza. */
  async list(authorizedFetch: AuthorizedFetch): Promise<DiningCalendarsOutcome> {
    try {
      return await interpretList(await authorizedFetch(BASE));
    } catch {
      return { status: 'unavailable' };
    }
  },

  /** Pide un calendario con `GET /api/dining/calendars/{id}`; el `id` se codifica. Nunca rechaza. */
  async get(authorizedFetch: AuthorizedFetch, id: string): Promise<DiningCalendarOutcome> {
    try {
      return await interpretGet(await authorizedFetch(`${BASE}/${encodeURIComponent(id)}`));
    } catch {
      return { status: 'unavailable' };
    }
  },

  /** Crea el calendario vigente con `POST /api/dining/calendars`: solo nombre, fechas y precio. Nunca rechaza. */
  async create(
    authorizedFetch: AuthorizedFetch,
    { name, startDate, endDate, priceCents }: CreateDiningCalendarInput,
  ): Promise<CreateDiningCalendarOutcome> {
    try {
      return await interpretCreate(
        await authorizedFetch(BASE, {
          method: 'POST',
          headers: JSON_HEADERS,
          body: JSON.stringify({ name, startDate, endDate, priceCents }),
        }),
      );
    } catch {
      return { status: 'unavailable' };
    }
  },

  /** Cambia el nombre o el periodo con `PATCH /api/dining/calendars/{id}`. Nunca rechaza. */
  update(
    authorizedFetch: AuthorizedFetch,
    id: string,
    changes: UpdateDiningCalendarInput,
  ): Promise<UpdateDiningCalendarOutcome> {
    return write(authorizedFetch, 'PATCH', id, '', changes);
  },

  /** Deja los días sin comedor como `closedDays` con `PUT /api/dining/calendars/{id}/days`. Nunca rechaza. */
  replaceClosedDays(
    authorizedFetch: AuthorizedFetch,
    id: string,
    closedDays: readonly string[],
  ): Promise<UpdateDiningCalendarOutcome> {
    return write(authorizedFetch, 'PUT', id, '/days', { closedDays });
  },

  /** Cambia el precio (céntimos) desde mañana con `PUT /api/dining/calendars/{id}/price`. Nunca rechaza. */
  changePrice(
    authorizedFetch: AuthorizedFetch,
    id: string,
    priceCents: number,
  ): Promise<UpdateDiningCalendarOutcome> {
    return write(authorizedFetch, 'PUT', id, '/price', { priceCents });
  },

  /**
   * Archiva el calendario con `POST /api/dining/calendars/{id}/archive`. Con `confirmDaysWithoutList` envía la
   * confirmación de archivar aunque haya días de comedor pasados sin lista; sin ella, no hay cuerpo. Nunca
   * rechaza.
   */
  archive(
    authorizedFetch: AuthorizedFetch,
    id: string,
    confirmDaysWithoutList = false,
  ): Promise<UpdateDiningCalendarOutcome> {
    return write(
      authorizedFetch,
      'POST',
      id,
      '/archive',
      confirmDaysWithoutList ? { confirmDaysWithoutList: true } : undefined,
    );
  },
};
