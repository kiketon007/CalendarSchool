import type { IsoDate } from '../time/isoDate.js';
import type { ClassMonthData } from './diningClassMonth.js';

/**
 * Puerto de lectura de la asistencia de una clase en un rango del calendario (US-COMEDOR-13): la clase actual,
 * sus listas con los alumnos que asistieron y las fichas de esos alumnos, en un número fijo de consultas. El
 * colegio sale siempre de la identidad.
 */
export interface DiningClassMonthRepository {
  getData(
    schoolId: string,
    calendarId: string,
    classId: string,
    from: IsoDate,
    to: IsoDate,
  ): Promise<ClassMonthData>;
}
