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

/** Lo que se cambia de un tipo: su color y/o si es el predeterminado del colegio. */
export interface MealTypeChanges {
  readonly color?: SubjectColor;
  readonly isDefault?: boolean;
}

/**
 * Resultado de cambiar un tipo: cómo quedó, el color y la marca de predeterminado que tenía antes y el
 * identificador del otro tipo que dejó de ser el predeterminado, si lo había (`null` si no).
 */
export interface MealTypeChange {
  readonly mealType: MealType;
  readonly previousColor: SubjectColor;
  readonly previousIsDefault: boolean;
  readonly previousDefaultId: string | null;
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
   * Cambia el color y/o el predeterminado del tipo `id` del colegio en una sola transacción. Devuelve `null` si
   * no existe en el colegio (inexistente o de otro colegio; el identificador ya es un UUID, la presentación
   * descarta los demás) y lanza `MealTypeColorInUse` si otro tipo del colegio ya usa ese color, sin cambiar
   * nada. Guardar lo que ya tiene no es un error. Con `isDefault: true`, el tipo que lo era deja de serlo en la
   * misma transacción: como mucho hay uno por colegio, también ante dos cambios simultáneos.
   */
  update(schoolId: string, id: string, changes: MealTypeChanges): Promise<MealTypeChange | null>;
}
