import type { IsoDate } from '../time/isoDate.js';
import type { ClassListData } from './diningClassList.js';

/**
 * Puerto de lectura de los alumnos que comieron en una clase un día (US-COMEDOR-6). Devuelve `null` si esa
 * clase no tiene lista ese día en ese calendario del colegio. El colegio sale siempre de la identidad.
 */
export interface DiningClassListRepository {
  findAttendees(
    schoolId: string,
    calendarId: string,
    classId: string,
    date: IsoDate,
  ): Promise<ClassListData | null>;
}
