import type { DiningCalendar } from '../../domain/dining/diningCalendar.js';
import type { DiningCalendarRepository } from '../../domain/dining/diningCalendarRepository.js';
import { DiningCalendarNotFound } from '../../domain/dining/diningErrors.js';

export interface GetDiningCalendarDependencies {
  diningCalendarRepository: Pick<DiningCalendarRepository, 'findById'>;
}

/**
 * Caso de uso: devuelve un calendario del comedor del colegio de la identidad, vigente o archivado, con sus
 * días sin comedor y sus precios. Lanza `DiningCalendarNotFound` si es de otro colegio o no existe.
 */
export class GetDiningCalendar {
  constructor(private readonly dependencies: GetDiningCalendarDependencies) {}

  async execute({
    schoolId,
    calendarId,
  }: {
    schoolId: string;
    calendarId: string;
  }): Promise<DiningCalendar> {
    const calendar = await this.dependencies.diningCalendarRepository.findById(
      schoolId,
      calendarId,
    );
    if (calendar === null) {
      throw new DiningCalendarNotFound();
    }
    return calendar;
  }
}
