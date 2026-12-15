import { addDays, isoWeekday } from './isoDates';

/** Un mes de la cuadrícula: sus semanas de lunes a domingo, con `null` en los días de otro mes. */
export interface DiningMonth {
  /** `AAAA-MM`. */
  key: string;
  year: number;
  /** 1 a 12. */
  month: number;
  weeks: (string | null)[][];
}

/** Los meses naturales que toca un periodo, del que contiene el inicio al que contiene el fin. */
function monthKeys(start: string, end: string): string[] {
  const keys: string[] = [];
  let year = Number(start.slice(0, 4));
  let month = Number(start.slice(5, 7));
  const last = end.slice(0, 7);
  for (;;) {
    const key = `${String(year)}-${String(month).padStart(2, '0')}`;
    keys.push(key);
    if (key >= last) {
      return keys;
    }
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
}

/** Todos los días de un mes (`AAAA-MM`) como `AAAA-MM-DD`. */
function daysOf(key: string): string[] {
  const days: string[] = [];
  for (let date = `${key}-01`; date.startsWith(key); date = addDays(date, 1)) {
    days.push(date);
  }
  return days;
}

/**
 * Los meses del periodo con sus semanas de lunes a domingo. Cada semana tiene siempre 7 celdas: los días de
 * los meses vecinos son `null` (no se repiten en dos meses). Un periodo que cruza de año sigue en orden. Todos
 * los días del mes aparecen, también los que quedan fuera del periodo: decidir cuáles se pueden pulsar es de
 * quien pinta.
 */
export function diningMonths(start: string, end: string): DiningMonth[] {
  return monthKeys(start, end).map((key) => {
    const weeks: (string | null)[][] = [];
    let week: (string | null)[] = [];
    for (const date of daysOf(key)) {
      if (week.length === 0) {
        week = Array.from({ length: isoWeekday(date) - 1 }, () => null);
      }
      week.push(date);
      if (week.length === 7) {
        weeks.push(week);
        week = [];
      }
    }
    if (week.length > 0) {
      weeks.push([...week, ...Array.from({ length: 7 - week.length }, () => null)]);
    }
    return { key, year: Number(key.slice(0, 4)), month: Number(key.slice(5, 7)), weeks };
  });
}
