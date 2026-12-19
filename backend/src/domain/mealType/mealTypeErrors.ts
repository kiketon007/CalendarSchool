/**
 * El colegio ya tiene un tipo de comida con ese nombre, sin distinguir mayúsculas (ni espacios sobrantes,
 * que ya se limpiaron) pero distinguiendo las tildes (`409 MEAL_TYPE_ALREADY_EXISTS`). Lo lanza el
 * repositorio al violarse el índice único del colegio y del nombre normalizado, así que también cubre dos
 * altas simultáneas.
 */
export class MealTypeAlreadyExists extends Error {
  constructor() {
    super('Ya existe un tipo de comida con ese nombre en el colegio');
    this.name = 'MealTypeAlreadyExists';
  }
}
