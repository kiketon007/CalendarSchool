import type { SubjectColor } from '../subject/subject.js';
import type { MealType } from './mealType.js';

/** Tipo de comida nuevo, con el nombre limpio, su forma normalizada para comparar y su color. */
export interface NewMealType {
  /** UUIDv7. */
  readonly id: string;
  readonly name: string;
  /** Nombre limpio en minúsculas; sirve para la unicidad en el colegio. */
  readonly normalizedName: string;
  /** Color de la paleta que ningún otro tipo del colegio usa (índice único). */
  readonly color: SubjectColor;
}

/** Resultado de cambiar el color: el tipo tal como quedó y el color que tenía antes. */
export interface MealTypeColorChange {
  readonly mealType: MealType;
  readonly previousColor: SubjectColor;
}

/**
 * Puerto de los tipos de comida. Todo método recibe el colegio, que sale siempre de la identidad de la
 * petición: los tipos de otro colegio no existen para quien llama.
 */
export interface MealTypeRepository {
  /**
   * Crea el tipo de comida en el colegio y lo devuelve tal como quedó guardado. Lanza `MealTypeAlreadyExists`
   * si el colegio ya tiene uno con el mismo nombre normalizado y `MealTypeColorInUse` si otro tipo del
   * colegio ya usa ese color (por ejemplo, otra alta simultánea que lo cogió antes).
   */
  create(schoolId: string, mealType: NewMealType): Promise<MealType>;

  /** Tipos de comida del colegio, sin ordenar (el orden lo decide la aplicación). */
  listBySchool(schoolId: string): Promise<MealType[]>;

  /**
   * Cambia el color del tipo `id` del colegio. Devuelve `null` si no existe en el colegio (inexistente o de otro
   * colegio; el identificador ya es un UUID, la presentación descarta los demás) y lanza `MealTypeColorInUse` si otro tipo del colegio ya
   * usa ese color. Guardar el color que ya tiene no es un error.
   */
  updateColor(
    schoolId: string,
    id: string,
    color: SubjectColor,
  ): Promise<MealTypeColorChange | null>;
}
