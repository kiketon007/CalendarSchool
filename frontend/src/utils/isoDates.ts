/**
 * Operaciones sobre fechas `AAAA-MM-DD` (el calendario del comedor trabaja con días, no con instantes). Se
 * calculan siempre con UTC para que la hora local del navegador no desplace el día. Son las mismas reglas que
 * `domain/time/isoDate.ts` del backend.
 */

const MS_PER_DAY = 86_400_000;

function toUtc(date: string): number {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return Date.UTC(year, month - 1, day);
}

/** Suma (o resta, si es negativo) días naturales. */
export function addDays(date: string, days: number): string {
  return new Date(toUtc(date) + days * MS_PER_DAY).toISOString().slice(0, 10);
}

/** Día de la semana ISO: 1 lunes … 7 domingo. */
export function isoWeekday(date: string): number {
  const weekday = new Date(toUtc(date)).getUTCDay();
  return weekday === 0 ? 7 : weekday;
}

/** Sábado o domingo. */
export function isWeekend(date: string): boolean {
  return isoWeekday(date) >= 6;
}

/** `AAAA-MM-DD` es una fecha real del calendario (el 30 de febrero no lo es). */
export function isRealDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(text)) {
    return false;
  }
  return new Date(toUtc(text)).toISOString().slice(0, 10) === text;
}

/**
 * Día desde el que se aplicaría un cambio de precio: mañana, o el inicio del periodo si aún no ha empezado;
 * `null` si ya no queda ningún día del periodo por delante. Es la regla del servidor, solo para la ayuda
 * «Se aplicará desde el …»: la fecha que manda es la del servidor.
 */
export function priceChangeDate(today: string, start: string, end: string): string | null {
  if (today < start) {
    return start;
  }
  const tomorrow = addDays(today, 1);
  return tomorrow > end ? null : tomorrow;
}

/** Suma años conservando mes y día; el 29 de febrero de un año no bisiesto pasa al 28 de febrero. */
export function addYears(date: string, years: number): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const target = year + years;
  const lastDay = new Date(Date.UTC(target, month, 0)).getUTCDate();
  return `${String(target).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(
    Math.min(day, lastDay),
  ).padStart(2, '0')}`;
}

/** Una fecha `AAAA-MM-DD` escrita en el idioma («8 sept 2026»), con UTC para que la hora local no la desplace. */
export function formatIsoDate(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`),
  );
}

/** Una fecha `AAAA-MM-DD` como `DD/MM/AAAA`, igual en todos los idiomas: es la que escribe la hoja de Google. */
export function formatNumericDate(date: string): string {
  const [year, month, day] = date.split('-');
  return `${day ?? ''}/${month ?? ''}/${year ?? ''}`;
}
