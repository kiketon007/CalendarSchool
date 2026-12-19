import type { MealType } from '../../domain/mealType/mealType.js';
import type { MealTypeRepository } from '../../domain/mealType/mealTypeRepository.js';
import { compareText } from '../courses/courseOrdering.js';

/**
 * Caso de uso: lista los tipos de comida de un colegio (US-CONFIG-MEALS), ordenados alfabéticamente por
 * nombre con la comparación del castellano de `courseOrdering` (sin distinguir mayúsculas, con la «ñ» tras la
 * «n» y las tildes junto a su vocal) y, a igualdad, por identificador. La colación de PostgreSQL depende de
 * cómo se creó la base de datos, así que el orden es de la aplicación y es el mismo en todos los entornos. El
 * colegio lo toma el router de la identidad de la petición y nunca de lo que envía el cliente.
 */
export class ListMealTypes {
  constructor(
    private readonly dependencies: {
      mealTypeRepository: Pick<MealTypeRepository, 'listBySchool'>;
    },
  ) {}

  async execute({ schoolId }: { schoolId: string }): Promise<MealType[]> {
    const mealTypes = await this.dependencies.mealTypeRepository.listBySchool(schoolId);
    return [...mealTypes].sort(
      (a, b) => compareText(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
  }
}
