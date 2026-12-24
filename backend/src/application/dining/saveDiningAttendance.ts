import type { DiningAttendancePanel } from '../../domain/dining/diningAttendance.js';
import type { DiningAttendanceRepository } from '../../domain/dining/diningAttendanceRepository.js';
import { DiningAttendanceRejected } from '../../domain/dining/diningErrors.js';
import type { Clock } from '../../domain/time/clock.js';
import type { UserRole } from '../../domain/user/user.js';
import type { ApplicationLogger } from '../applicationLogger.js';
import { ValidationError, type FieldError } from '../validationError.js';
import { authorizeAttendanceDate } from './attendanceAccess.js';
import { parseSaveAttendanceRequest } from './saveAttendanceRequest.js';

export interface SaveDiningAttendanceDependencies {
  diningAttendanceRepository: Pick<DiningAttendanceRepository, 'save'>;
  clock: Clock;
  logger: ApplicationLogger;
}

export interface SaveDiningAttendanceInput {
  schoolId: string;
  actorId: string;
  role: UserRole;
  classId: string;
  /** La fecha de la ruta tal como llegó. */
  date: unknown;
  /** El cuerpo tal como llegó: este caso de uso lo valida. */
  body: unknown;
}

/**
 * Caso de uso: guarda la lista de asistencia de una clase en un día. Orden de las comprobaciones: fecha
 * (`ValidationError`), rol y día (`Forbidden` para un `MEMBER` con otra fecha, antes de mirar el cuerpo) y
 * cuerpo (`ValidationError`). El repositorio comprueba bajo el bloqueo que el día esté abierto
 * (`DiningDayNotOpen`) y que los alumnos encajen (`DiningAttendanceRejected`, que se traduce a errores por
 * campo). Registra `DINING_ATTENDANCE_SAVED` con identificadores y recuentos (también el de tipos de comida
 * asignados a alumnos añadidos): nunca nombres de alumnos ni tipos.
 */
export class SaveDiningAttendance {
  constructor(private readonly dependencies: SaveDiningAttendanceDependencies) {}

  async execute({
    schoolId,
    actorId,
    role,
    classId,
    date,
    body,
  }: SaveDiningAttendanceInput): Promise<DiningAttendancePanel> {
    const { diningAttendanceRepository, clock, logger } = this.dependencies;

    const day = authorizeAttendanceDate(date, role, clock);
    const parsed = parseSaveAttendanceRequest(body);
    if (!parsed.success) {
      throw new ValidationError(parsed.details);
    }

    let result;
    try {
      result = await diningAttendanceRepository.save({
        schoolId,
        classId,
        date: day,
        today: clock.today(),
        actorId,
        save: parsed.data,
      });
    } catch (error) {
      if (error instanceof DiningAttendanceRejected) {
        throw new ValidationError(error.issues as FieldError[]);
      }
      throw error;
    }

    logger.info(
      {
        event: 'DINING_ATTENDANCE_SAVED',
        school_id: schoolId,
        actor_id: actorId,
        class_id: classId,
        date: day,
        list_created: result.listCreated,
        changed: parsed.data.changes.length,
        removed: parsed.data.removals.length,
        // Solo el recuento: relacionar a un alumno con su tipo de comida es un dato sensible (US-COMEDOR-19).
        meal_types_changed: parsed.data.changes.filter(({ mealTypeId }) => mealTypeId !== undefined)
          .length,
      },
      'Lista de asistencia del comedor guardada',
    );
    return result.panel;
  }
}
