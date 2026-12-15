import type { DiningCalendar } from '../../domain/dining/diningCalendar.js';
import type { DiningCalendarRepository } from '../../domain/dining/diningCalendarRepository.js';
import {
  DiningCalendarAlreadyActive,
  DiningCalendarAlreadyExists,
} from '../../domain/dining/diningErrors.js';
import { normalizeName } from '../../domain/course/courseNames.js';
import type { ApplicationLogger } from '../applicationLogger.js';
import type { IdGenerator } from '../registration/idGenerator.js';
import { ValidationError } from '../validationError.js';
import { parseCreateDiningCalendarRequest } from './createDiningCalendarRequest.js';

export interface CreateDiningCalendarDependencies {
  diningCalendarRepository: Pick<DiningCalendarRepository, 'create'>;
  idGenerator: IdGenerator;
  logger: ApplicationLogger;
}

export interface CreateDiningCalendarInput {
  /** Colegio de la identidad de la petición, nunca del cliente. */
  schoolId: string;
  /** Persona que crea el calendario, de la identidad de la petición. */
  actorId: string;
  /** Cuerpo de la petición tal como llegó: este caso de uso lo valida. */
  body: unknown;
}

/**
 * Caso de uso: crea el calendario vigente del comedor del colegio de la identidad (US-COMEDOR-1) con su
 * primer tramo de precio desde el inicio del periodo. Valida el cuerpo (`ValidationError`), genera el
 * identificador y delega en el repositorio, que lanza `DiningCalendarAlreadyActive` si el colegio ya tiene
 * uno vigente y `DiningCalendarAlreadyExists` si el nombre ya está en uso. Un periodo que empieza antes de
 * hoy se admite. Registra `DINING_CALENDAR_CREATED` o `DINING_CALENDAR_CREATION_REJECTED` solo con
 * identificadores: ni el nombre ni el precio van al log.
 */
export class CreateDiningCalendar {
  constructor(private readonly dependencies: CreateDiningCalendarDependencies) {}

  async execute({ schoolId, actorId, body }: CreateDiningCalendarInput): Promise<DiningCalendar> {
    const { diningCalendarRepository, idGenerator, logger } = this.dependencies;

    const parsed = parseCreateDiningCalendarRequest(body);
    if (!parsed.success) {
      throw new ValidationError(parsed.details);
    }
    const { name, startDate, endDate, priceCents } = parsed.data;

    let calendar: DiningCalendar;
    try {
      calendar = await diningCalendarRepository.create(schoolId, {
        id: idGenerator.generate(),
        name,
        normalizedName: normalizeName(name),
        startDate,
        endDate,
        priceCents,
      });
    } catch (error) {
      if (
        error instanceof DiningCalendarAlreadyActive ||
        error instanceof DiningCalendarAlreadyExists
      ) {
        logger.warn(
          {
            event: 'DINING_CALENDAR_CREATION_REJECTED',
            school_id: schoolId,
            actor_id: actorId,
            reason: error instanceof DiningCalendarAlreadyActive ? 'already_active' : 'duplicate',
          },
          'Calendario del comedor rechazado',
        );
      }
      throw error;
    }

    logger.info(
      {
        event: 'DINING_CALENDAR_CREATED',
        school_id: schoolId,
        actor_id: actorId,
        calendar_id: calendar.id,
      },
      'Calendario del comedor creado',
    );
    return calendar;
  }
}
