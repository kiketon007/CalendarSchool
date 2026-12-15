import type { DiningCalendar } from '../../domain/dining/diningCalendar.js';
import type { DiningCalendarRepository } from '../../domain/dining/diningCalendarRepository.js';
import {
  DiningCalendarArchived,
  DiningCalendarNotFound,
} from '../../domain/dining/diningErrors.js';

/**
 * Lee el calendario para decidir una escritura: lanza `DiningCalendarNotFound` si no es del colegio y
 * `DiningCalendarArchived` si está archivado. El repositorio vuelve a comprobarlo bajo el bloqueo de la
 * escritura; esta lectura solo da los datos con los que validar el cuerpo.
 */
export async function loadWritableCalendar(
  repository: Pick<DiningCalendarRepository, 'findById'>,
  schoolId: string,
  calendarId: string,
): Promise<DiningCalendar> {
  const calendar = await repository.findById(schoolId, calendarId);
  if (calendar === null) {
    throw new DiningCalendarNotFound();
  }
  if (calendar.archivedAt !== null) {
    throw new DiningCalendarArchived();
  }
  return calendar;
}
