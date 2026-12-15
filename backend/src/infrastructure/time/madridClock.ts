import type { Clock } from '../../domain/time/clock.js';

/**
 * Reloj de producción: el día de hoy en Europe/Madrid, igual para todos los colegios. El servidor corre en
 * UTC (Lambda), así que formatea siempre con la zona y nunca con la hora local del proceso. `now` permite
 * fijar el instante en los tests.
 */
export function createMadridClock(now: () => Date = () => new Date()): Clock {
  // `en-CA` escribe la fecha como AAAA-MM-DD.
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return { today: () => formatter.format(now()), now };
}
