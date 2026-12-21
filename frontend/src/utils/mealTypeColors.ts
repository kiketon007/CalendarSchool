import type { MealTypeColor } from '../services/mealTypesService';

/** Identificador de la opción de un color del selector de un tipo de comida, para llevarle el foco al abrir el modal. */
export const mealTypeColorOptionId = (color: MealTypeColor) => `meal-type-color-${color}`;
