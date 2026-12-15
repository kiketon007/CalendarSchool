/**
 * Fecha de calendario sin hora: texto `AAAA-MM-DD`. Se compara y se ordena como cadena, así que el dominio
 * nunca usa `Date` para decidir un día (la hora local o UTC desplazaría la fecha).
 */
export type IsoDate = string;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/u;
const MS_PER_DAY = 86_400_000;

/** Convierte una fecha ya válida a milisegundos UTC a medianoche. */
function toUtc(date: IsoDate): number {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return Date.UTC(year, month - 1, day);
}

/** Escribe unos milisegundos UTC como `AAAA-MM-DD`. */
function fromUtc(ms: number): IsoDate {
  return new Date(ms).toISOString().slice(0, 10);
}

/** El texto tiene la forma `AAAA-MM-DD`, aunque no sea una fecha real (`2027-02-30`). */
export function isIsoDateFormat(text: string): boolean {
  return ISO_DATE.test(text);
}

/** El texto es una fecha real del calendario `AAAA-MM-DD`: el mes 1-12 y el día existe en ese mes. */
export function isRealIsoDate(text: string): boolean {
  const match = ISO_DATE.exec(text);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1) {
    return false;
  }
  return day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Suma (o resta, si es negativo) días naturales. */
export function addDays(date: IsoDate, days: number): IsoDate {
  return fromUtc(toUtc(date) + days * MS_PER_DAY);
}

/** Suma años conservando mes y día; el 29 de febrero de un año no bisiesto pasa al 28 de febrero. */
export function addYears(date: IsoDate, years: number): IsoDate {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const target = year + years;
  const lastDay = new Date(Date.UTC(target, month, 0)).getUTCDate();
  return `${String(target).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(
    Math.min(day, lastDay),
  ).padStart(2, '0')}`;
}

/** Día de la semana ISO: 1 lunes … 7 domingo. */
export function isoWeekday(date: IsoDate): number {
  const weekday = new Date(toUtc(date)).getUTCDay();
  return weekday === 0 ? 7 : weekday;
}

/** Sábado o domingo. */
export function isWeekend(date: IsoDate): boolean {
  return isoWeekday(date) >= 6;
}

/** Negativo si `a` es anterior a `b`, 0 si son la misma y positivo si es posterior. */
export function compareIsoDates(a: IsoDate, b: IsoDate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Días naturales de `from` a `to` (negativo si `to` es anterior). */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((toUtc(to) - toUtc(from)) / MS_PER_DAY);
}
