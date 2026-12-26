import type { IsoDate } from '../time/isoDate.js';
import type { ReportClass, ReportList, ReportMealTypeCount } from './diningReport.js';
import type { DaySheetCount } from './diningDaySheet.js';

/** Lo que el informe necesita de la base de datos, además del calendario. */
export interface DiningReportData {
  /** Las listas del calendario en el rango, con sus asistentes ya contados. */
  readonly lists: readonly ReportList[];
  /** Todas las clases del colegio con su curso y el día de su creación en hora de Madrid. */
  readonly classes: readonly ReportClass[];
  /**
   * Los asistentes del día por tipo de comida (el de la ficha de hoy), solo si el rango es un único día; `null`
   * en los demás. Los que no tienen tipo, o cuya ficha se borró, van con `mealType: null`.
   */
  readonly mealTypes: readonly ReportMealTypeCount[] | null;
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

  /**
   * Los asistentes de un día por clase y tipo de comida (el de la ficha de hoy), para la hoja de Google
   * (US-COMEDOR-20): el mismo cálculo que el recuento por tipo del informe, agrupado también por clase. Un
   * alumno sin tipo, con la ficha borrada o con un tipo de otro colegio va con `mealTypeId: null`, así que
   * la suma de todos los grupos es el total de asistentes del día del informe.
   */
  getDayMealTypesByClass(
    schoolId: string,
    calendarId: string,
    date: IsoDate,
  ): Promise<readonly DaySheetCount[]>;
}
