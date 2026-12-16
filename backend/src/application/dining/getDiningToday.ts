import type { DiningAttendanceRepository } from '../../domain/dining/diningAttendanceRepository.js';
import type { DiningCalendarRepository } from '../../domain/dining/diningCalendarRepository.js';
import { diningDayStatus, type DiningDayStatus } from '../../domain/dining/diningDayStatus.js';
import type { Clock } from '../../domain/time/clock.js';
import type { IsoDate } from '../../domain/time/isoDate.js';

export interface GetDiningTodayDependencies {
  diningCalendarRepository: Pick<DiningCalendarRepository, 'findActive'>;
  diningAttendanceRepository: Pick<DiningAttendanceRepository, 'countAttendees'>;
  clock: Clock;
}

export interface DiningToday {
  date: IsoDate;
  status: DiningDayStatus;
  /** Asistentes de hoy en las listas de todas las clases del colegio. */
  attendees: number;
}

/**
 * Caso de uso: dice qué día es hoy en hora de Madrid y si hay comedor, para los dos roles. Un `MEMBER` no
 * puede consultar el calendario, así que esto solo devuelve el estado de hoy y el total de asistentes de hoy
 * (US-COMEDOR-3): nunca los días marcados, los precios ni el desglose por clase.
 */
export class GetDiningToday {
  constructor(private readonly dependencies: GetDiningTodayDependencies) {}

  async execute({ schoolId }: { schoolId: string }): Promise<DiningToday> {
    const { diningCalendarRepository, diningAttendanceRepository, clock } = this.dependencies;
    const date = clock.today();
    const [calendar, attendees] = await Promise.all([
      diningCalendarRepository.findActive(schoolId),
      diningAttendanceRepository.countAttendees(schoolId, date),
    ]);
    return { date, status: diningDayStatus(calendar, date, date), attendees };
  }
}
