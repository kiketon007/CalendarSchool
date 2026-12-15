import type { IsoDate } from '../time/isoDate.js';
import type { DiningCalendar, DiningCalendarSummary } from './diningCalendar.js';

/** Calendario nuevo: su primer tramo de precio empieza en `startDate`. */
export interface NewDiningCalendar {
  /** UUIDv7. */
  readonly id: string;
  readonly name: string;
  readonly normalizedName: string;
  readonly startDate: IsoDate;
  readonly endDate: IsoDate;
  readonly priceCents: number;
}

/** Cambios de la ficha del calendario: solo los campos presentes se modifican. */
export interface DiningCalendarChanges {
  readonly name?: string;
  readonly normalizedName?: string;
  readonly startDate?: IsoDate;
  readonly endDate?: IsoDate;
}

/**
 * Puerto de los calendarios del comedor. Todo método recibe el colegio, que sale siempre de la identidad de
 * la petición: un calendario de otro colegio no existe para quien llama. Cada escritura es una transacción
 * que bloquea el calendario; lanza `DiningCalendarNotFound` si no es del colegio y `DiningCalendarArchived`
 * si está archivado, sin escribir nada, y devuelve el calendario tal como quedó guardado.
 */
export interface DiningCalendarRepository {
  /**
   * Crea el calendario vigente con su primer tramo de precio. Lanza `DiningCalendarAlreadyActive` si el
   * colegio ya tiene uno vigente y `DiningCalendarAlreadyExists` si el nombre normalizado ya existe.
   */
  create(schoolId: string, calendar: NewDiningCalendar): Promise<DiningCalendar>;

  /** Calendarios del colegio sin días ni precios, sin ordenar (el orden lo decide la aplicación). */
  listBySchool(schoolId: string): Promise<DiningCalendarSummary[]>;

  /** El calendario vigente del colegio con sus días y precios, o `null` si no tiene ninguno. */
  findActive(schoolId: string): Promise<DiningCalendar | null>;

  /** El calendario con sus días y precios, o `null` si no es del colegio o no existe. */
  findById(schoolId: string, calendarId: string): Promise<DiningCalendar | null>;

  /**
   * Aplica los cambios de nombre y periodo. En la misma transacción borra los días sin comedor que quedan
   * fuera del nuevo periodo y, si el inicio se adelanta, mueve el primer tramo de precio al nuevo inicio.
   * Lanza `DiningCalendarAlreadyExists` si el nuevo nombre ya existe y `DiningPeriodExcludesLists` si el
   * periodo nuevo deja fuera una lista de asistencia guardada (se comprueba bajo el bloqueo).
   */
  update(
    schoolId: string,
    calendarId: string,
    changes: DiningCalendarChanges,
  ): Promise<DiningCalendar>;

  /**
   * Deja los días sin comedor exactamente como `closedDays` (ya normalizados y dentro del periodo). Lanza
   * `DiningClosedDaysHaveLists` si alguno de ellos ya tiene lista de asistencia (se comprueba bajo el
   * bloqueo) y no escribe nada.
   */
  replaceClosedDays(
    schoolId: string,
    calendarId: string,
    closedDays: readonly IsoDate[],
  ): Promise<DiningCalendar>;

  /**
   * Graba el precio desde `effectiveFrom`: sustituye el tramo de esa fecha si existe y no toca ningún otro.
   */
  changePrice(
    schoolId: string,
    calendarId: string,
    effectiveFrom: IsoDate,
    priceCents: number,
  ): Promise<DiningCalendar>;

  /**
   * Pone `archivedAt` al calendario. Si tiene días de comedor pasados sin lista y `confirmDaysWithoutList`
   * es falso, lanza `DiningCalendarDaysWithoutList` con esos días (calculados bajo el bloqueo).
   */
  archive(
    schoolId: string,
    calendarId: string,
    archivedAt: Date,
    confirmDaysWithoutList: boolean,
  ): Promise<DiningCalendar>;
}
