import type { DiningCalendarRepository } from '../../domain/dining/diningCalendarRepository.js';
import {
  sortClassListStudents,
  type DiningClassList,
} from '../../domain/dining/diningClassList.js';
import type { DiningClassListRepository } from '../../domain/dining/diningClassListRepository.js';
import {
  DiningAttendanceListNotFound,
  DiningCalendarNotFound,
} from '../../domain/dining/diningErrors.js';
import { ValidationError, type FieldError } from '../validationError.js';
import { parseIsoDateField } from './diningFields.js';

export interface GetDiningClassListDependencies {
  diningCalendarRepository: Pick<DiningCalendarRepository, 'findById'>;
  diningClassListRepository: DiningClassListRepository;
}

export interface GetDiningClassListInput {
  schoolId: string;
  calendarId: string;
  classId: string;
  /** La fecha de la ruta tal como llegó: este caso de uso la valida. */
  date: unknown;
}

/**
 * Caso de uso: los alumnos que comieron en una clase un día de un calendario del comedor, vigente o archivado,
 * en solo lectura (US-COMEDOR-6). Lanza `ValidationError` si la fecha no es real, `DiningCalendarNotFound` si
 * el calendario no es del colegio y `DiningAttendanceListNotFound` si la clase no tiene lista ese día; el
 * puerto solo encuentra listas del colegio, así que una clase de otro colegio es también «sin lista». El
 * orden (apellidos y nombre, con los alumnos borrados al final) lo da el dominio. Quien lo llama es siempre
 * `ADMIN`: lo exige el router.
 */
export class GetDiningClassList {
  constructor(private readonly dependencies: GetDiningClassListDependencies) {}

  async execute({
    schoolId,
    calendarId,
    classId,
    date,
  }: GetDiningClassListInput): Promise<DiningClassList> {
    const { diningCalendarRepository, diningClassListRepository } = this.dependencies;

    const details: FieldError[] = [];
    const day = parseIsoDateField(date, 'date', details);
    if (day === undefined) {
      throw new ValidationError(details);
    }
    const calendar = await diningCalendarRepository.findById(schoolId, calendarId);
    if (calendar === null) {
      throw new DiningCalendarNotFound();
    }
    const data = await diningClassListRepository.findAttendees(schoolId, calendarId, classId, day);
    if (data === null) {
      throw new DiningAttendanceListNotFound();
    }
    return {
      calendarId,
      date: day,
      classId,
      className: data.className,
      courseName: data.courseName,
      attendees: data.attendees.length,
      students: sortClassListStudents(data.attendees),
    };
  }
}
