import type { IsoDate } from './isoDate.js';

/**
 * Puerto del reloj de negocio. Los casos de uso nunca leen la fecha del sistema: preguntan aquí qué día
 * es «hoy», que en producción es el de Europe/Madrid para todos los colegios.
 */
export interface Clock {
  /** El día de hoy como `AAAA-MM-DD`. */
  today(): IsoDate;
  /** El instante actual, para sellar un suceso (por ejemplo, cuándo se archivó un calendario). */
  now(): Date;
}
