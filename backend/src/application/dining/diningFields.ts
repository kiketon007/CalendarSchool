import type { IsoDate } from '../../domain/time/isoDate.js';
import { isIsoDateFormat, isRealIsoDate } from '../../domain/time/isoDate.js';
import { COURSE_NAME_CHARACTERS, nameField } from '../courses/courseFields.js';
import type { FieldError, FieldErrorCode } from '../validationError.js';

/** Máximo de caracteres del nombre de un calendario del comedor, tras limpiarlo. */
export const MAX_DINING_NAME = 50;
/** Máximo de días sin comedor en una petición (un curso entero más un margen). */
export const MAX_CLOSED_DAYS = 366;
/** Precio máximo por persona y día: 99,99 euros, en céntimos. */
export const MAX_PRICE_CENTS = 9999;

/** Nombre de un calendario del comedor: las reglas del nombre de un curso con 50 caracteres como máximo. */
const DINING_NAME = nameField(MAX_DINING_NAME, COURSE_NAME_CHARACTERS);

/** Lee el nombre: añade `name` a `details` si no es válido. */
export function parseDiningName(value: unknown, details: FieldError[]): string | undefined {
  const name = DINING_NAME.safeParse(value);
  if (!name.success) {
    details.push({ field: 'name', code: name.error.issues[0]?.message as FieldErrorCode });
    return undefined;
  }
  return name.data;
}

/** Lee una fecha `AAAA-MM-DD`: `REQUIRED` si falta, `INVALID_FORMAT` si no es una fecha real escrita así. */
export function parseIsoDateField(
  value: unknown,
  field: string,
  details: FieldError[],
): IsoDate | undefined {
  if (value === undefined || value === null) {
    details.push({ field, code: 'REQUIRED' });
    return undefined;
  }
  if (typeof value !== 'string' || !isIsoDateFormat(value) || !isRealIsoDate(value)) {
    details.push({ field, code: 'INVALID_FORMAT' });
    return undefined;
  }
  return value;
}

/**
 * Lee el precio en céntimos: `REQUIRED` si falta, `INVALID_FORMAT` si no es un entero y `OUT_OF_RANGE` si no
 * está entre 0 y 9999.
 */
export function parsePriceCents(value: unknown, details: FieldError[]): number | undefined {
  if (value === undefined || value === null) {
    details.push({ field: 'priceCents', code: 'REQUIRED' });
    return undefined;
  }
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    details.push({ field: 'priceCents', code: 'INVALID_FORMAT' });
    return undefined;
  }
  if (value < 0 || value > MAX_PRICE_CENTS) {
    details.push({ field: 'priceCents', code: 'OUT_OF_RANGE' });
    return undefined;
  }
  return value;
}
