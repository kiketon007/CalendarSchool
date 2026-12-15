import type { DiningAttendancePanel } from '../../domain/dining/diningAttendance.js';
import type { DiningAttendanceRepository } from '../../domain/dining/diningAttendanceRepository.js';
import type { Clock } from '../../domain/time/clock.js';
import type { UserRole } from '../../domain/user/user.js';
import { authorizeAttendanceDate } from './attendanceAccess.js';

export interface GetDiningAttendanceDependencies {
  diningAttendanceRepository: Pick<DiningAttendanceRepository, 'getPanel'>;
  clock: Clock;
}

export interface GetDiningAttendanceInput {
  schoolId: string;
  role: UserRole;
  classId: string;
  /** La fecha de la ruta tal como llegó: este caso de uso la valida. */
  date: unknown;
}

/**
 * Caso de uso: el panel para pasar lista de una clase en un día. Un `MEMBER` solo puede pedir el día de hoy
 * (`Forbidden` con otro); un `ADMIN`, cualquiera. Lanza `ValidationError` si la fecha no es real y
 * `DiningClassNotFound` si la clase no es del colegio.
 */
export class GetDiningAttendance {
  constructor(private readonly dependencies: GetDiningAttendanceDependencies) {}

  async execute({
    schoolId,
    role,
    classId,
    date,
  }: GetDiningAttendanceInput): Promise<DiningAttendancePanel> {
    const { diningAttendanceRepository, clock } = this.dependencies;
    const day = authorizeAttendanceDate(date, role, clock);
    return diningAttendanceRepository.getPanel(schoolId, classId, day, clock.today());
  }
}
