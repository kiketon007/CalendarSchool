import type { components } from '../api/generated/schema';
import { parseEuros } from '../utils/euros';
import { addDays, addYears, isRealDate, isWeekend } from '../utils/isoDates';
import { COURSE_NAME_CHARACTERS, nameRule, type FieldErrorCode } from './courseValidation';

type FieldError = components['schemas']['FieldError'];

/** Máximo de caracteres del nombre de un calendario del comedor, tras limpiarlo. */
export const MAX_DINING_NAME = 50;
/** Máximo de días sin comedor que acepta el servidor en una petición. */
export const MAX_CLOSED_DAYS = 366;
/** Precio máximo por persona y día, en céntimos (99,99 €). */
export const MAX_PRICE_CENTS = 9999;

// Las reglas son las mismas que valida el backend (createDiningCalendarRequest.ts y diningRules.ts). Ambos
// lados recorren la tabla test-fixtures/dining-calendar-fields.json para que no diverjan.

/** Nombre: las reglas del nombre de un curso con 50 caracteres como máximo. */
export const validateDiningName = nameRule(MAX_DINING_NAME, COURSE_NAME_CHARACTERS);

/**
 * Una fecha `AAAA-MM-DD`: ausente (`undefined` o `null`) es `REQUIRED`; cualquier otra cosa que no sea una
 * fecha real escrita así, `INVALID_FORMAT`. Acepta `unknown` porque la tabla compartida prueba valores que no
 * son texto.
 */
export function validateDiningDate(value: unknown): FieldErrorCode | undefined {
  if (value === undefined || value === null) {
    return 'REQUIRED';
  }
  return typeof value === 'string' && isRealDate(value) ? undefined : 'INVALID_FORMAT';
}

/** Un día sin comedor de la lista: lo mismo que una fecha, y un elemento vacío es `REQUIRED`. */
export const validateClosedDay = validateDiningDate;

/** El precio en céntimos: `REQUIRED` si falta, `INVALID_FORMAT` si no es un entero, `OUT_OF_RANGE` fuera de 0 a 9999. */
export function validatePriceCents(value: unknown): FieldErrorCode | undefined {
  if (value === undefined || value === null) {
    return 'REQUIRED';
  }
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    return 'INVALID_FORMAT';
  }
  return value < 0 || value > MAX_PRICE_CENTS ? 'OUT_OF_RANGE' : undefined;
}

/**
 * El periodo: el fin no es anterior al inicio (`INVALID_RANGE`) y dura como mucho 12 meses (`TOO_LONG`: el
 * fin, como mucho, el día anterior al mismo día del año siguiente; desde un 29 de febrero, el 28 de febrero
 * del año siguiente). Las dos fechas han de ser válidas.
 */
export function validateDiningPeriod(start: string, end: string): FieldErrorCode | undefined {
  if (end < start) {
    return 'INVALID_RANGE';
  }
  const nextYear = addYears(start, 1);
  const last = start.endsWith('-02-29') ? nextYear : addDays(nextYear, -1);
  return end > last ? 'TOO_LONG' : undefined;
}

/**
 * El precio escrito en euros: vacío es `REQUIRED`; lo que no es un importe con coma o punto y hasta 2
 * decimales, `INVALID_FORMAT`; y un importe de más de 99,99, `OUT_OF_RANGE`.
 */
export function validatePriceText(text: string): FieldErrorCode | undefined {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return 'REQUIRED';
  }
  if (parseEuros(trimmed) !== null) {
    return undefined;
  }
  return /^\d+(?:[.,]\d{1,2})?$/u.test(trimmed) ? 'OUT_OF_RANGE' : 'INVALID_FORMAT';
}

/** Lo que escribe la persona en el formulario del calendario: el precio solo existe al crearlo. */
export interface DiningCalendarFormValues {
  name: string;
  startDate: string;
  endDate: string;
  /** El precio escrito en euros; `undefined` al editar la ficha, que no lo lleva. */
  price?: string;
}

/** Un error por campo del formulario; ausente si el campo es válido. */
export interface DiningCalendarErrors {
  name?: FieldErrorCode;
  startDate?: FieldErrorCode;
  endDate?: FieldErrorCode;
  price?: FieldErrorCode;
}

/** Una fecha escrita en el formulario: vacía es `REQUIRED`, si no, se valida como cualquier fecha. */
function validateDateText(text: string): FieldErrorCode | undefined {
  return text === '' ? 'REQUIRED' : validateDiningDate(text);
}

/**
 * Valida el formulario como el servidor: el nombre, las dos fechas, el periodo (solo si las dos fechas son
 * válidas, en `endDate`) y el precio si lo lleva.
 */
export function validateDiningCalendar(values: DiningCalendarFormValues): DiningCalendarErrors {
  const errors: DiningCalendarErrors = {};
  const name = validateDiningName(values.name);
  const startDate = validateDateText(values.startDate);
  const endDate = validateDateText(values.endDate);
  if (name) {
    errors.name = name;
  }
  if (startDate) {
    errors.startDate = startDate;
  }
  if (endDate) {
    errors.endDate = endDate;
  }
  if (!startDate && !endDate) {
    const period = validateDiningPeriod(values.startDate, values.endDate);
    if (period) {
      errors.endDate = period;
    }
  }
  if (values.price !== undefined) {
    const price = validatePriceText(values.price);
    if (price) {
      errors.price = price;
    }
  }
  return errors;
}

/** El precio del formulario en céntimos, o `null` si no es un importe válido. */
export function priceCentsOf(price: string): number | null {
  return parseEuros(price);
}

/** Los errores del servidor repartidos por campo del formulario (`priceCents` es el campo `price`). */
export function diningErrorsFromServer(details: readonly FieldError[]): DiningCalendarErrors {
  const errors: DiningCalendarErrors = {};
  for (const { field, code } of details) {
    const key =
      field === 'priceCents'
        ? 'price'
        : field === 'name' || field === 'startDate' || field === 'endDate'
          ? field
          : undefined;
    if (key !== undefined && errors[key] === undefined) {
      errors[key] = code;
    }
  }
  return errors;
}

/** ¿Difiere el formulario de lo guardado? Compara el nombre limpio y las fechas. */
export function hasDiningDataChanges(
  saved: { name: string; startDate: string; endDate: string },
  values: DiningCalendarFormValues,
): boolean {
  const clean = (text: string) => text.normalize('NFC').trim().replace(/\s+/gu, ' ');
  return (
    clean(values.name) !== saved.name ||
    values.startDate !== saved.startDate ||
    values.endDate !== saved.endDate
  );
}

/**
 * Valida un rango «desde–hasta» del formulario «Marcar un rango» dentro del periodo del calendario: las
 * dos fechas son obligatorias, el inicio no es posterior al fin y ambas caen dentro del periodo.
 * Devuelve el campo y el código del primer problema, o `undefined`.
 */
export function validateClosedRange(
  from: string,
  to: string,
  period: { startDate: string; endDate: string },
): { field: 'from' | 'to'; code: FieldErrorCode } | undefined {
  const fromError = validateDateText(from);
  if (fromError) {
    return { field: 'from', code: fromError };
  }
  const toError = validateDateText(to);
  if (toError) {
    return { field: 'to', code: toError };
  }
  if (from < period.startDate || from > period.endDate) {
    return { field: 'from', code: 'OUT_OF_RANGE' };
  }
  if (to < period.startDate || to > period.endDate) {
    return { field: 'to', code: 'OUT_OF_RANGE' };
  }
  return from > to ? { field: 'to', code: 'INVALID_RANGE' } : undefined;
}

/** Los días laborables de `from` a `to`, ambos incluidos. */
export function workingDaysBetween(from: string, to: string): string[] {
  const days: string[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    if (!isWeekend(date)) {
      days.push(date);
    }
  }
  return days;
}
