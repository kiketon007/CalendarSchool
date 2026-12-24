import type { MealType } from '../../domain/mealType/mealType.js';
import { MealTypeColorInUse, MealTypeNotFound } from '../../domain/mealType/mealTypeErrors.js';
import type { MealTypeRepository } from '../../domain/mealType/mealTypeRepository.js';
import type { ApplicationLogger } from '../applicationLogger.js';
import { parseUpdateMealTypeRequest } from './updateMealTypeRequest.js';

export interface UpdateMealTypeDependencies {
  mealTypeRepository: Pick<MealTypeRepository, 'update'>;
  logger: ApplicationLogger;
}

export interface UpdateMealTypeInput {
  /** Colegio de la identidad de la petición, nunca del cliente. */
  schoolId: string;
  /** Persona que cambia el tipo, de la identidad de la petición. */
  actorId: string;
  /** Identificador del tipo, de la ruta: puede no ser un UUID. */
  id: string;
  /** Cuerpo de la petición tal como llegó: este caso de uso lo valida. */
  body: unknown;
}

/**
 * Caso de uso: cambia el color y/o el predeterminado de un tipo de comida del colegio de la identidad
 * (US-CONFIG-MEALS_b y US-CONFIG-MEALS_e). Valida el cuerpo (`ValidationError` con `color` o `isDefault`) y delega
 * en el repositorio, que en una sola transacción garantiza que ningún otro tipo del colegio tenga ese color
 * (`MealTypeColorInUse`, `409`, también ante dos cambios simultáneos) y que como mucho uno sea el
 * predeterminado. Un tipo inexistente, de otro colegio o con un identificador que no es un UUID lanza
 * `MealTypeNotFound` (`404`). Es idempotente. Solo se cambian esos dos campos; cualquier otra propiedad del
 * cuerpo se ignora.
 *
 * Registra `MEAL_TYPE_COLOR_CHANGED` con los colores anterior y nuevo si llegó `color`,
 * `MEAL_TYPE_DEFAULT_CHANGED` si el predeterminado cambió de verdad (con el tipo que dejó de serlo) o
 * `MEAL_TYPE_COLOR_CHANGE_REJECTED`; el registro lleva identificadores y colores, nunca datos de alumnos.
 */
export class UpdateMealType {
  constructor(private readonly dependencies: UpdateMealTypeDependencies) {}

  async execute({ schoolId, actorId, id, body }: UpdateMealTypeInput): Promise<MealType> {
    const { mealTypeRepository, logger } = this.dependencies;

    const update = parseUpdateMealTypeRequest(body);

    let change;
    try {
      change = await mealTypeRepository.update(schoolId, id, update);
    } catch (error) {
      if (error instanceof MealTypeColorInUse) {
        logger.warn(
          {
            event: 'MEAL_TYPE_COLOR_CHANGE_REJECTED',
            school_id: schoolId,
            actor_id: actorId,
            meal_type_id: id,
            reason: 'color_in_use',
          },
          'Cambio de color rechazado: otro tipo del colegio ya usa ese color',
        );
      }
      throw error;
    }
    if (change === null) {
      throw new MealTypeNotFound();
    }

    if (update.color !== undefined) {
      logger.info(
        {
          event: 'MEAL_TYPE_COLOR_CHANGED',
          school_id: schoolId,
          actor_id: actorId,
          meal_type_id: change.mealType.id,
          previous_color: change.previousColor,
          color: change.mealType.color,
        },
        'Color del tipo de comida cambiado',
      );
    }
    if (update.isDefault !== undefined && change.previousIsDefault !== change.mealType.isDefault) {
      logger.info(
        {
          event: 'MEAL_TYPE_DEFAULT_CHANGED',
          school_id: schoolId,
          actor_id: actorId,
          meal_type_id: change.mealType.id,
          is_default: change.mealType.isDefault,
          previous_default_id: change.previousDefaultId,
        },
        'Tipo de comida predeterminado cambiado',
      );
    }
    return change.mealType;
  }
}
