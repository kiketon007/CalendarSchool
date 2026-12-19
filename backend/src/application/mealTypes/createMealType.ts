import type { MealType } from '../../domain/mealType/mealType.js';
import { MealTypeAlreadyExists } from '../../domain/mealType/mealTypeErrors.js';
import type { MealTypeRepository } from '../../domain/mealType/mealTypeRepository.js';
import { normalizeName } from '../../domain/text/names.js';
import type { ApplicationLogger } from '../applicationLogger.js';
import type { IdGenerator } from '../registration/idGenerator.js';
import { ValidationError } from '../validationError.js';
import { parseCreateMealTypeRequest } from './createMealTypeRequest.js';

export interface CreateMealTypeDependencies {
  mealTypeRepository: Pick<MealTypeRepository, 'create'>;
  idGenerator: IdGenerator;
  logger: ApplicationLogger;
}

export interface CreateMealTypeInput {
  /** Colegio de la identidad de la petición, nunca del cliente. */
  schoolId: string;
  /** Persona que da de alta el tipo, de la identidad de la petición. */
  actorId: string;
  /** Cuerpo de la petición tal como llegó: este caso de uso lo valida. */
  body: unknown;
}

/**
 * Caso de uso: da de alta un tipo de comida en el colegio de la identidad (US-CONFIG-MEALS). Valida y limpia
 * el cuerpo (`ValidationError` con `name` si no vale), genera el identificador y delega en el repositorio,
 * que garantiza la unicidad con un índice: lanza `MealTypeAlreadyExists` (`409`) si el colegio ya tiene un
 * nombre igual sin distinguir mayúsculas. El colegio no se lee nunca del cuerpo. Registra
 * `MEAL_TYPE_CREATED` o `MEAL_TYPE_CREATION_REJECTED`; el nombre de un tipo no es un dato personal y puede
 * constar en el log con su identificador mientras no esté ligado a ningún alumno.
 */
export class CreateMealType {
  constructor(private readonly dependencies: CreateMealTypeDependencies) {}

  async execute({ schoolId, actorId, body }: CreateMealTypeInput): Promise<MealType> {
    const { mealTypeRepository, idGenerator, logger } = this.dependencies;

    const parsed = parseCreateMealTypeRequest(body);
    if (!parsed.success) {
      throw new ValidationError(parsed.details);
    }
    const { name } = parsed.data;

    let mealType: MealType;
    try {
      mealType = await mealTypeRepository.create(schoolId, {
        id: idGenerator.generate(),
        name,
        normalizedName: normalizeName(name),
      });
    } catch (error) {
      if (error instanceof MealTypeAlreadyExists) {
        logger.warn(
          {
            event: 'MEAL_TYPE_CREATION_REJECTED',
            school_id: schoolId,
            actor_id: actorId,
            reason: 'duplicate_name',
          },
          'Tipo de comida rechazado: el nombre ya existe en el colegio',
        );
      }
      throw error;
    }

    logger.info(
      {
        event: 'MEAL_TYPE_CREATED',
        school_id: schoolId,
        actor_id: actorId,
        meal_type_id: mealType.id,
        name: mealType.name,
      },
      'Tipo de comida creado',
    );
    return mealType;
  }
}
