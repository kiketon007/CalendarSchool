import type { DiningCalendarSummary } from '../../domain/dining/diningCalendar.js';
import type { DiningCalendarRepository } from '../../domain/dining/diningCalendarRepository.js';

export interface ListDiningCalendarsDependencies {
  diningCalendarRepository: Pick<DiningCalendarRepository, 'listBySchool'>;
}

/**
 * Caso de uso: lista los calendarios del comedor del colegio de la identidad, sin días ni precios. Primero el
 * vigente (si lo hay) y después los archivados, del más reciente al más antiguo.
 */
export class ListDiningCalendars {
  constructor(private readonly dependencies: ListDiningCalendarsDependencies) {}

  async execute({ schoolId }: { schoolId: string }): Promise<DiningCalendarSummary[]> {
    const calendars = await this.dependencies.diningCalendarRepository.listBySchool(schoolId);
    return [...calendars].sort((a, b) => {
      if (a.archivedAt === null || b.archivedAt === null) {
        return Number(b.archivedAt === null) - Number(a.archivedAt === null);
      }
      return b.archivedAt.getTime() - a.archivedAt.getTime() || b.id.localeCompare(a.id);
    });
  }
}
