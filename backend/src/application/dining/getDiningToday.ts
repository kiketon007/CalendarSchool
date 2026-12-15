import type { DiningCalendarRepository } from '../../domain/dining/diningCalendarRepository.js';
import { diningDayStatus, type DiningDayStatus } from '../../domain/dining/diningDayStatus.js';
import type { Clock } from '../../domain/time/clock.js';
import type { IsoDate } from '../../domain/time/isoDate.js';

export interface GetDiningTodayDependencies {
  diningCalendarRepository: Pick<DiningCalendarRepository, 'findActive'>;
  clock: Clock;
}

export interface DiningToday {
  date: IsoDate;
  status: DiningDayStatus;
}

/**
 * Caso de uso: dice qué día es hoy en hora de Madrid y si hay comedor, para los dos roles. Un `MEMBER` no
 * puede consultar el calendario, así que esto solo devuelve el estado de hoy: nunca los días marcados ni
 * los precios.
 */
export class GetDiningToday {
  constructor(private readonly dependencies: GetDiningTodayDependencies) {}

  async execute({ schoolId }: { schoolId: string }): Promise<DiningToday> {
    const { diningCalendarRepository, clock } = this.dependencies;
    const date = clock.today();
    const calendar = await diningCalendarRepository.findActive(schoolId);
    return { date, status: diningDayStatus(calendar, date, date) };
  }
}
