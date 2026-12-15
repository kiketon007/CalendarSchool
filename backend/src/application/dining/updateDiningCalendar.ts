import { normalizeName } from '../../domain/course/courseNames.js';
import type { DiningCalendar } from '../../domain/dining/diningCalendar.js';
import type { DiningCalendarRepository } from '../../domain/dining/diningCalendarRepository.js';
import {
  DiningCalendarAlreadyExists,
  DiningCalendarArchived,
  DiningCalendarNotFound,
  DiningPeriodExcludesLists,
} from '../../domain/dining/diningErrors.js';
import { periodErrors } from '../../domain/dining/diningRules.js';
import type { ApplicationLogger } from '../applicationLogger.js';
import { ValidationError } from '../validationError.js';
import { loadWritableCalendar } from './loadWritableCalendar.js';
import { parseUpdateDiningCalendarRequest } from './updateDiningCalendarRequest.js';

export interface UpdateDiningCalendarDependencies {
  diningCalendarRepository: Pick<DiningCalendarRepository, 'findById' | 'update'>;
  logger: ApplicationLogger;
}

export interface UpdateDiningCalendarInput {
  schoolId: string;
  actorId: string;
  calendarId: string;
  /** Cuerpo de la petición tal como llegó: este caso de uso lo valida. */
  body: unknown;
}

/**
 * Caso de uso: cambia el nombre o el periodo de un calendario vigente del comedor. Valida el cuerpo y las
 * reglas del periodo resultante (rango y 12 meses), y delega en el repositorio, que en la misma transacción
 * borra los días sin comedor que quedan fuera del periodo y, si el inicio se adelanta, mueve el primer
 * tramo de precio. `DiningCalendarNotFound`, `DiningCalendarArchived` y `DiningCalendarAlreadyExists` suben
 * tal cual. Registra `DINING_CALENDAR_UPDATED` con los **nombres** de los campos cambiados (`name`,
 * `period`, `closedDays`), nunca sus valores.
 */
export class UpdateDiningCalendar {
  constructor(private readonly dependencies: UpdateDiningCalendarDependencies) {}

  async execute({
    schoolId,
    actorId,
    calendarId,
    body,
  }: UpdateDiningCalendarInput): Promise<DiningCalendar> {
    const { diningCalendarRepository, logger } = this.dependencies;

    const parsed = parseUpdateDiningCalendarRequest(body);
    if (!parsed.success) {
      throw new ValidationError(parsed.details);
    }
    const changes = parsed.data;

    const current = await this.load(schoolId, actorId, calendarId);
    const startDate = changes.startDate ?? current.startDate;
    const endDate = changes.endDate ?? current.endDate;
    const issues = periodErrors(startDate, endDate);
    if (issues.length > 0) {
      throw new ValidationError(issues);
    }

    let updated: DiningCalendar;
    try {
      updated = await diningCalendarRepository.update(schoolId, calendarId, {
        ...(changes.name === undefined
          ? {}
          : { name: changes.name, normalizedName: normalizeName(changes.name) }),
        ...(changes.startDate === undefined ? {} : { startDate: changes.startDate }),
        ...(changes.endDate === undefined ? {} : { endDate: changes.endDate }),
      });
    } catch (error) {
      this.reject(schoolId, actorId, error);
      if (error instanceof DiningPeriodExcludesLists) {
        throw new ValidationError(
          error.fields.map((field) => ({ field, code: 'NOT_ALLOWED' as const })),
        );
      }
      throw error;
    }

    const changed: string[] = [];
    if (updated.name !== current.name) {
      changed.push('name');
    }
    if (updated.startDate !== current.startDate || updated.endDate !== current.endDate) {
      changed.push('period');
    }
    if (updated.closedDays.length !== current.closedDays.length) {
      changed.push('closedDays');
    }
    logger.info(
      {
        event: 'DINING_CALENDAR_UPDATED',
        school_id: schoolId,
        actor_id: actorId,
        calendar_id: calendarId,
        changed,
      },
      'Calendario del comedor actualizado',
    );
    return updated;
  }

  private async load(schoolId: string, actorId: string, calendarId: string) {
    try {
      return await loadWritableCalendar(
        this.dependencies.diningCalendarRepository,
        schoolId,
        calendarId,
      );
    } catch (error) {
      this.reject(schoolId, actorId, error);
      throw error;
    }
  }

  private reject(schoolId: string, actorId: string, error: unknown): void {
    const reason =
      error instanceof DiningCalendarNotFound
        ? 'not_found'
        : error instanceof DiningCalendarArchived
          ? 'archived'
          : error instanceof DiningCalendarAlreadyExists
            ? 'duplicate'
            : null;
    if (reason !== null) {
      this.dependencies.logger.warn(
        {
          event: 'DINING_CALENDAR_UPDATE_REJECTED',
          school_id: schoolId,
          actor_id: actorId,
          reason,
        },
        'Modificación del calendario del comedor rechazada',
      );
    }
  }
}
