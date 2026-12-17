import { addDays } from './isoDates';

/** El periodo del calendario. */
export interface ReportPeriod {
  startDate: string;
  endDate: string;
}

/** Un mes del informe, ya recortado al periodo del calendario. */
export interface ReportMonth {
  /** `AAAA-MM`. */
  key: string;
  from: string;
  to: string;
}

/** El último día de un mes `AAAA-MM`. */
function lastDayOf(key: string): string {
  const year = Number(key.slice(0, 4));
  const month = Number(key.slice(5, 7));
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${key}-${String(last).padStart(2, '0')}`;
}

/** El mes `AAAA-MM` del que es un día `AAAA-MM-DD`. */
export const monthOf = (date: string): string => date.slice(0, 7);

/**
 * Los meses naturales que toca el periodo, cada uno con su rango recortado al periodo (el primero empieza el
 * día de inicio y el último acaba el día de fin). Un periodo que cruza de año sigue en orden.
 */
export function reportMonths({ startDate, endDate }: ReportPeriod): ReportMonth[] {
  const months: ReportMonth[] = [];
  let year = Number(startDate.slice(0, 4));
  let month = Number(startDate.slice(5, 7));
  const last = monthOf(endDate);
  for (;;) {
    const key = `${String(year)}-${String(month).padStart(2, '0')}`;
    const from = key === monthOf(startDate) ? startDate : `${key}-01`;
    const end = lastDayOf(key);
    months.push({ key, from, to: key === last || end > endDate ? endDate : end });
    if (key >= last) {
      return months;
    }
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
}

/** El nombre de un mes `AAAA-MM` en el formato del idioma («septiembre de 2026», «September 2026»). */
export function monthLabel(key: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${key}-01T00:00:00Z`));
}

/** El nombre de un mes con mayúscula inicial, para un título o una fila («Septiembre de 2026»). */
export function monthTitle(key: string, locale: string): string {
  const label = monthLabel(key, locale);
  return label.charAt(0).toLocaleUpperCase(locale) + label.slice(1);
}

/** El rango de un mes `AAAA-MM` recortado al periodo, o `undefined` si el mes no lo toca. */
export function monthRange(key: string, period: ReportPeriod): ReportMonth | undefined {
  return reportMonths(period).find((month) => month.key === key);
}

/**
 * El día con el que se abre la pestaña «Día»: hoy si cae en el periodo, el último día del periodo si ya
 * terminó y el primero si aún no ha empezado.
 */
export function defaultReportDay(today: string, { startDate, endDate }: ReportPeriod): string {
  if (today > endDate) {
    return endDate;
  }
  return today < startDate ? startDate : today;
}

/** El mes con el que se abre la pestaña «Mes»: el del día por defecto. */
export function defaultReportMonth(today: string, period: ReportPeriod): string {
  return monthOf(defaultReportDay(today, period));
}

/** El día anterior o posterior, sin salir del periodo. */
export function shiftReportDay(
  day: string,
  delta: number,
  { startDate, endDate }: ReportPeriod,
): string {
  const next = addDays(day, delta);
  return next < startDate ? startDate : next > endDate ? endDate : next;
}
