import type { MealType } from './mealType.js';

/** Tipo de comida nuevo, con el nombre limpio y su forma normalizada para comparar. */
export interface NewMealType {
  /** UUIDv7. */
  readonly id: string;
  readonly name: string;
  /** Nombre limpio en minúsculas; sirve para la unicidad en el colegio. */
  readonly normalizedName: string;
}

/**
 * Puerto de los tipos de comida. Todo método recibe el colegio, que sale siempre de la identidad de la
 * petición: los tipos de otro colegio no existen para quien llama.
 */
export interface MealTypeRepository {
  /**
   * Crea el tipo de comida en el colegio y lo devuelve tal como quedó guardado. Lanza `MealTypeAlreadyExists`
   * si el colegio ya tiene uno con el mismo nombre normalizado.
   */
  create(schoolId: string, mealType: NewMealType): Promise<MealType>;

  /** Tipos de comida del colegio, sin ordenar (el orden lo decide la aplicación). */
  listBySchool(schoolId: string): Promise<MealType[]>;
}
