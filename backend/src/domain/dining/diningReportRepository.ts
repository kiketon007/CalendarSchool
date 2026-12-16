import type { IsoDate } from '../time/isoDate.js';
import type { ReportClass, ReportList } from './diningReport.js';

/** Lo que el informe necesita de la base de datos, además del calendario. */
export interface DiningReportData {
  /** Las listas del calendario en el rango, con sus asistentes ya contados. */
  readonly lists: readonly ReportList[];
  /** Todas las clases del colegio con su curso y el día de su creación en hora de Madrid. */
  readonly classes: readonly ReportClass[];
}

/**
 * Puerto de lectura del informe del comedor. Cuenta los asistentes de cada lista en la base de datos, en una
 * sola consulta agregada, sin leer las asistencias una a una. El colegio sale siempre de la identidad.
 */
export interface DiningReportRepository {
  getData(
    schoolId: string,
    calendarId: string,
    from: IsoDate,
    to: IsoDate,
  ): Promise<DiningReportData>;
}
