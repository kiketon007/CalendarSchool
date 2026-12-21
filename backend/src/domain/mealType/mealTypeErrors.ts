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

/**
 * Otro tipo de comida del colegio ya usa ese color (`409 MEAL_TYPE_COLOR_IN_USE`). Lo lanza el repositorio al
 * violarse el índice único del colegio y del color, así que cubre también dos altas o dos cambios
 * simultáneos al mismo color. En el alta, el caso de uso lo recoge y vuelve a elegir con los colores
 * actualizados; solo llega al cliente en el cambio de color.
 */
export class MealTypeColorInUse extends Error {
  constructor() {
    super('Otro tipo de comida del colegio ya usa ese color');
    this.name = 'MealTypeColorInUse';
  }
}

/**
 * El colegio ya tiene el máximo de tipos de comida, uno por color de la paleta
 * (`409 MEAL_TYPE_LIMIT_REACHED`).
 */
export class MealTypeLimitReached extends Error {
  constructor() {
    super('El colegio ya tiene el máximo de 12 tipos de comida, uno por color');
    this.name = 'MealTypeLimitReached';
  }
}

/**
 * El tipo de comida no existe en el colegio de la identidad: no existe, es de otro colegio o su identificador
 * no es un UUID. No se distingue el caso (`404 NOT_FOUND`).
 */
export class MealTypeNotFound extends Error {
  constructor() {
    super('El tipo de comida no existe');
    this.name = 'MealTypeNotFound';
  }
}
