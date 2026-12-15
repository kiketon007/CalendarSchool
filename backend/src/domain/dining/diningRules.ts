import { addDays, addYears, isWeekend, type IsoDate } from '../time/isoDate.js';
import type { DiningCalendar, DiningPrice } from './diningCalendar.js';

/** Error del periodo, en el campo `endDate` (`INVALID_RANGE` o `TOO_LONG`). */
export interface PeriodIssue {
  field: 'endDate';
  code: 'INVALID_RANGE' | 'TOO_LONG';
}

/** Último día que admite un periodo que empieza en `start`: 12 meses como mucho. */
function lastAllowedEnd(start: IsoDate): IsoDate {
  const sameDayNextYear = addYears(start, 1);
  // Desde un 29 de febrero, el límite es el 28 de febrero del año siguiente (el mismo día no bisiesto).
  return start.endsWith('-02-29') ? sameDayNextYear : addDays(sameDayNextYear, -1);
}

/**
 * Reglas del periodo: el fin no es anterior al inicio y el periodo dura como mucho 12 meses (el fin, como
 * mucho, el día anterior al mismo día del año siguiente al inicio).
 */
export function periodErrors(start: IsoDate, end: IsoDate): PeriodIssue[] {
  if (end < start) {
    return [{ field: 'endDate', code: 'INVALID_RANGE' }];
  }
  if (end > lastAllowedEnd(start)) {
    return [{ field: 'endDate', code: 'TOO_LONG' }];
  }
  return [];
}

/** Resultado de normalizar los días sin comedor de una petición. */
export interface NormalizedClosedDays {
  /** Días laborables dentro del periodo, ordenados y sin repetidos. */
  days: IsoDate[];
  /** Posiciones (desde 0) de los días laborables que caen fuera del periodo. */
  outOfRange: number[];
}

/**
 * Normaliza los días sin comedor: ignora sábados y domingos (siempre son días sin comedor y no se guardan),
 * guarda los repetidos una sola vez, los ordena y señala los laborables que quedan fuera del periodo.
 */
export function normalizeClosedDays(
  requested: readonly IsoDate[],
  start: IsoDate,
  end: IsoDate,
): NormalizedClosedDays {
  const days = new Set<IsoDate>();
  const outOfRange: number[] = [];
  requested.forEach((date, index) => {
    if (isWeekend(date)) {
      return;
    }
    if (date < start || date > end) {
      outOfRange.push(index);
      return;
    }
    days.add(date);
  });
  return { days: [...days].sort(), outOfRange };
}

/**
 * Día desde el que se aplica un cambio de precio: mañana, o el inicio del periodo si aún no ha empezado.
 * `null` si ya no queda ningún día del periodo por delante (mañana es posterior al fin).
 */
export function priceChangeDate(today: IsoDate, start: IsoDate, end: IsoDate): IsoDate | null {
  if (today < start) {
    return start;
  }
  const tomorrow = addDays(today, 1);
  return tomorrow > end ? null : tomorrow;
}

/** Precio de un día: el del tramo con el mayor `effectiveFrom` menor o igual que la fecha, o `null` si ninguno. */
export function priceOn(prices: readonly DiningPrice[], date: IsoDate): number | null {
  let found: number | null = null;
  let foundFrom = '';
  for (const price of prices) {
    if (price.effectiveFrom <= date && price.effectiveFrom >= foundFrom) {
      found = price.priceCents;
      foundFrom = price.effectiveFrom;
    }
  }
  return found;
}

/**
 * Días de comedor del periodo anteriores a `today` (laborables y no marcados sin comedor) en los que ninguna
 * clase tiene lista, ordenados. El de hoy no cuenta: aún se está pasando lista.
 */
export function daysWithoutList(
  calendar: Pick<DiningCalendar, 'startDate' | 'endDate' | 'closedDays'>,
  listDates: Iterable<IsoDate>,
  today: IsoDate,
): IsoDate[] {
  const withList = new Set(listDates);
  const closed = new Set(calendar.closedDays);
  const last = addDays(today, -1) < calendar.endDate ? addDays(today, -1) : calendar.endDate;
  const days: IsoDate[] = [];
  for (let day = calendar.startDate; day <= last; day = addDays(day, 1)) {
    if (!isWeekend(day) && !closed.has(day) && !withList.has(day)) {
      days.push(day);
    }
  }
  return days;
}
