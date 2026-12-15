import { isWeekend, type IsoDate } from '../time/isoDate.js';
import type { DiningCalendar } from './diningCalendar.js';

/** Estado de una fecha frente al calendario vigente: solo `OPEN` admite lista de asistencia. */
export type DiningDayStatus =
  'OPEN' | 'WEEKEND' | 'CLOSED' | 'FUTURE' | 'OUTSIDE_PERIOD' | 'NO_ACTIVE_CALENDAR';

/** Lo que el estado necesita saber del calendario. */
export type DiningDayCalendar = Pick<
  DiningCalendar,
  'startDate' | 'endDate' | 'archivedAt' | 'closedDays'
>;

/**
 * Estado de `date` frente al calendario vigente del colegio y a `today` (hora de Madrid), comprobado en este
 * orden: sin calendario vigente (o archivado), fuera del periodo, futuro, fin de semana, día sin comedor y,
 * si ninguno, `OPEN`.
 */
export function diningDayStatus(
  calendar: DiningDayCalendar | null,
  date: IsoDate,
  today: IsoDate,
): DiningDayStatus {
  if (calendar === null || calendar.archivedAt !== null) {
    return 'NO_ACTIVE_CALENDAR';
  }
  if (date < calendar.startDate || date > calendar.endDate) {
    return 'OUTSIDE_PERIOD';
  }
  if (date > today) {
    return 'FUTURE';
  }
  if (isWeekend(date)) {
    return 'WEEKEND';
  }
  if (calendar.closedDays.includes(date)) {
    return 'CLOSED';
  }
  return 'OPEN';
}
