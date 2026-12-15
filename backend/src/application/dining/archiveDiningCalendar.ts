import type { DiningCalendar } from '../../domain/dining/diningCalendar.js';
import type { DiningCalendarRepository } from '../../domain/dining/diningCalendarRepository.js';
import type { Clock } from '../../domain/time/clock.js';
import type { ApplicationLogger } from '../applicationLogger.js';
import { ValidationError } from '../validationError.js';
import { parseArchiveRequest } from './archiveRequest.js';
import { loadWritableCalendar } from './loadWritableCalendar.js';

export interface ArchiveDiningCalendarDependencies {
  diningCalendarRepository: Pick<DiningCalendarRepository, 'findById' | 'archive'>;
  clock: Clock;
  logger: ApplicationLogger;
}

export interface ArchiveDiningCalendarInput {
  schoolId: string;
  actorId: string;
  calendarId: string;
  /** Cuerpo opcional tal como llegó: este caso de uso lo valida (`confirmDaysWithoutList`). */
  body?: unknown;
}

/**
 * Caso de uso: archiva el calendario vigente del comedor, que queda en solo lectura para siempre. Lanza
 * `DiningCalendarNotFound` si no es del colegio, `DiningCalendarArchived` si ya estaba archivado y
 * `DiningCalendarDaysWithoutList` si tiene días de comedor pasados sin lista y el cuerpo no trae
 * `confirmDaysWithoutList: true`. Registra `DINING_CALENDAR_ARCHIVED` con identificadores.
 */
export class ArchiveDiningCalendar {
  constructor(private readonly dependencies: ArchiveDiningCalendarDependencies) {}

  async execute({
    schoolId,
    actorId,
    calendarId,
    body,
  }: ArchiveDiningCalendarInput): Promise<DiningCalendar> {
    const { diningCalendarRepository, clock, logger } = this.dependencies;

    const parsed = parseArchiveRequest(body);
    if (!parsed.success) {
      throw new ValidationError(parsed.details);
    }

    await loadWritableCalendar(diningCalendarRepository, schoolId, calendarId);
    const archived = await diningCalendarRepository.archive(
      schoolId,
      calendarId,
      clock.now(),
      parsed.data.confirmDaysWithoutList,
    );
    logger.info(
      {
        event: 'DINING_CALENDAR_ARCHIVED',
        school_id: schoolId,
        actor_id: actorId,
        calendar_id: calendarId,
      },
      'Calendario del comedor archivado',
    );
    return archived;
  }
}
