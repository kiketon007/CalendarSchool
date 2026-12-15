import type { IsoDate } from '../time/isoDate.js';

/** Tramo de precio: desde `effectiveFrom` (incluido) cada día cuesta `priceCents` por persona. */
export interface DiningPrice {
  readonly effectiveFrom: IsoDate;
  /** Céntimos de euro, de 0 a 9999. */
  readonly priceCents: number;
}

/** Calendario del comedor sin sus días ni sus precios. `archivedAt` es nulo mientras está vigente. */
export interface DiningCalendarSummary {
  readonly id: string;
  readonly name: string;
  readonly startDate: IsoDate;
  readonly endDate: IsoDate;
  readonly archivedAt: Date | null;
}

/**
 * Calendario del comedor completo. Solo se guardan los días laborables sin comedor (`closedDays`, ordenados):
 * los fines de semana son siempre días sin comedor y se calculan. `prices` va del tramo más antiguo al más
 * reciente y su primer `effectiveFrom` es siempre menor o igual que `startDate`.
 */
export interface DiningCalendar extends DiningCalendarSummary {
  readonly closedDays: readonly IsoDate[];
  readonly prices: readonly DiningPrice[];
}
