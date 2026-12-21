import type { MealType } from '../../domain/mealType/mealType.js';
import { MealTypeColorInUse, MealTypeNotFound } from '../../domain/mealType/mealTypeErrors.js';
import type { MealTypeRepository } from '../../domain/mealType/mealTypeRepository.js';
import type { ApplicationLogger } from '../applicationLogger.js';
import { parseChangeMealTypeColorRequest } from './changeMealTypeColorRequest.js';

export interface ChangeMealTypeColorDependencies {
  mealTypeRepository: Pick<MealTypeRepository, 'updateColor'>;
  logger: ApplicationLogger;
}

export interface ChangeMealTypeColorInput {
  /** Colegio de la identidad de la petición, nunca del cliente. */
  schoolId: string;
  /** Persona que cambia el color, de la identidad de la petición. */
  actorId: string;
  /** Identificador del tipo, de la ruta: puede no ser un UUID. */
  id: string;
  /** Cuerpo de la petición tal como llegó: este caso de uso lo valida. */
  body: unknown;
}

/**
 * Caso de uso: cambia el color de un tipo de comida del colegio de la identidad (US-CONFIG-MEALS_b). Valida el
 * cuerpo (`ValidationError` con `color`), y delega en el repositorio, que garantiza con un índice que ningún
 * otro tipo del colegio tenga ese color: `MealTypeColorInUse` (`409`), también ante dos cambios simultáneos.
 * Un tipo inexistente, de otro colegio o con un identificador que no es un UUID lanza `MealTypeNotFound`
 * (`404`). Es idempotente: guardar el color que ya tiene no es un error. Solo se cambia el color; cualquier
 * otra propiedad del cuerpo se ignora.
 *
 * Registra `MEAL_TYPE_COLOR_CHANGED` con los colores anterior y nuevo, o `MEAL_TYPE_COLOR_CHANGE_REJECTED`; el
 * registro lleva identificadores y colores, nunca datos de alumnos.
 */
export class ChangeMealTypeColor {
  constructor(private readonly dependencies: ChangeMealTypeColorDependencies) {}

  async execute({ schoolId, actorId, id, body }: ChangeMealTypeColorInput): Promise<MealType> {
    const { mealTypeRepository, logger } = this.dependencies;

    const color = parseChangeMealTypeColorRequest(body);

    let change;
    try {
      change = await mealTypeRepository.updateColor(schoolId, id, color);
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
    return change.mealType;
  }
}
