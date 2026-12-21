import type { MealType } from '../../domain/mealType/mealType.js';
import { firstFreeMealTypeColor, MEAL_TYPE_LIMIT } from '../../domain/mealType/mealTypeColor.js';
import {
  MealTypeAlreadyExists,
  MealTypeColorInUse,
  MealTypeLimitReached,
} from '../../domain/mealType/mealTypeErrors.js';
import type { MealTypeRepository } from '../../domain/mealType/mealTypeRepository.js';
import { normalizeName } from '../../domain/text/names.js';
import type { ApplicationLogger } from '../applicationLogger.js';
import type { IdGenerator } from '../registration/idGenerator.js';
import { ValidationError } from '../validationError.js';
import { parseCreateMealTypeRequest } from './createMealTypeRequest.js';

export interface CreateMealTypeDependencies {
  mealTypeRepository: Pick<MealTypeRepository, 'create' | 'listBySchool'>;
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
 * nombre igual sin distinguir mayúsculas. El colegio no se lee nunca del cuerpo.
 *
 * El color (US-CONFIG-MEALS_b) no lo elige el cliente: se asigna el primero de la paleta que no usa ningún
 * otro tipo del colegio. Si no queda ninguno, el colegio ya tiene el máximo de tipos y se lanza
 * `MealTypeLimitReached` (`409`), salvo que el nombre ya exista, que manda `MealTypeAlreadyExists`. El color es
 * único en el colegio gracias a un índice: si otra alta simultánea se queda con el elegido, el repositorio
 * lanza `MealTypeColorInUse` y se vuelve a leer el colegio para elegir con los colores actualizados, como
 * mucho tantas veces como colores tiene la paleta (cada vuelta encuentra al menos un color más en uso).
 *
 * Registra `MEAL_TYPE_CREATED` o `MEAL_TYPE_CREATION_REJECTED`; el nombre de un tipo no es un dato personal y
 * puede constar en el log con su identificador mientras no esté ligado a ningún alumno.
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
    const normalizedName = normalizeName(name);
    const id = idGenerator.generate();

    const reject = (reason: 'duplicate_name' | 'limit_reached', message: string): void => {
      logger.warn(
        { event: 'MEAL_TYPE_CREATION_REJECTED', school_id: schoolId, actor_id: actorId, reason },
        message,
      );
    };

    let mealType: MealType | undefined;
    for (let attempt = 0; attempt < MEAL_TYPE_LIMIT && !mealType; attempt += 1) {
      const existing = await mealTypeRepository.listBySchool(schoolId);
      const color = firstFreeMealTypeColor(existing.map((type) => type.color));
      if (color === null) {
        if (existing.some((type) => normalizeName(type.name) === normalizedName)) {
          reject('duplicate_name', 'Tipo de comida rechazado: el nombre ya existe en el colegio');
          throw new MealTypeAlreadyExists();
        }
        break;
      }

      try {
        mealType = await mealTypeRepository.create(schoolId, { id, name, normalizedName, color });
      } catch (error) {
        if (error instanceof MealTypeColorInUse) {
          continue;
        }
        if (error instanceof MealTypeAlreadyExists) {
          reject('duplicate_name', 'Tipo de comida rechazado: el nombre ya existe en el colegio');
        }
        throw error;
      }
    }

    if (!mealType) {
      reject('limit_reached', 'Tipo de comida rechazado: el colegio ya tiene el máximo de tipos');
      throw new MealTypeLimitReached();
    }

    logger.info(
      {
        event: 'MEAL_TYPE_CREATED',
        school_id: schoolId,
        actor_id: actorId,
        meal_type_id: mealType.id,
        name: mealType.name,
        color: mealType.color,
      },
      'Tipo de comida creado',
    );
    return mealType;
  }
}
