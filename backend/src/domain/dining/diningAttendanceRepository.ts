import type { IsoDate } from '../time/isoDate.js';
import type { AttendanceSave, DiningAttendancePanel } from './diningAttendance.js';

/**
 * Puerto de las listas de asistencia del comedor. Todo método recibe el colegio, que sale siempre de la
 * identidad de la petición: una clase de otro colegio no existe para quien llama.
 */
export interface DiningAttendanceRepository {
  /**
   * El panel de la clase en `date` frente al calendario vigente y a `today`. Lanza `DiningClassNotFound` si la
   * clase no es del colegio. Con el día no abierto, las listas de alumnos van vacías.
   */
  getPanel(
    schoolId: string,
    classId: string,
    date: IsoDate,
    today: IsoDate,
  ): Promise<DiningAttendancePanel>;

  /**
   * Guarda la lista en una transacción que bloquea en modo compartido el calendario vigente: recalcula el
   * estado del día (lanza `DiningDayNotOpen` si no está abierto), crea o sella la lista y escribe fila a fila
   * los cambios y los quitados. Lanza `DiningClassNotFound` y `DiningAttendanceRejected` (alumnos que no
   * encajan, sin escribir nada) y devuelve el panel tal como queda.
   */
  save(input: {
    schoolId: string;
    classId: string;
    date: IsoDate;
    today: IsoDate;
    actorId: string;
    save: AttendanceSave;
  }): Promise<{ panel: DiningAttendancePanel; listCreated: boolean }>;

  /** Asistentes (`attended`) de las listas de todas las clases del colegio en `date`; 0 si no hay ninguna. */
  countAttendees(schoolId: string, date: IsoDate): Promise<number>;
}
