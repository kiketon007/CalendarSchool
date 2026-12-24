import type { components } from '../api/generated/schema';
import type { AuthorizedFetch } from '../session/authorizedFetch';
import { SUBJECT_COLORS } from '../utils/subjectOptions';
import { errorCodeOf, fieldErrorsOf, isRecord, readJson } from './httpResponse';

export type MealType = components['schemas']['MealType'];
/** Color de un tipo de comida: la paleta de las asignaturas, pero única por colegio. */
export type MealTypeColor = MealType['color'];

/** Máximo de tipos de comida de un colegio: uno por color de la paleta, que no se repite. */
export const MEAL_TYPE_LIMIT = SUBJECT_COLORS.length;
type FieldError = components['schemas']['FieldError'];

/** Resultado de pedir los tipos de comida, ya interpretado: la interfaz decide según el estado. */
export type MealTypesOutcome =
  | { status: 'loaded'; mealTypes: MealType[] }
  /** El rol de la sesión no puede verlos (`403 FORBIDDEN`): solo el `ADMIN`. */
  | { status: 'forbidden' }
  /** La sesión ya no es válida (tras haber intentado renovarla). */
  | { status: 'unauthenticated' }
  | { status: 'unavailable' };

/** Resultado de dar de alta un tipo de comida, ya interpretado por `error.code`. */
export type CreateMealTypeOutcome =
  | { status: 'created'; mealType: MealType }
  /** El servidor rechaza campos concretos (`400 VALIDATION_ERROR`). */
  | { status: 'validationError'; details: FieldError[] }
  /** El colegio ya tiene un tipo con ese nombre (`409 MEAL_TYPE_ALREADY_EXISTS`). */
  | { status: 'alreadyExists' }
  /** El colegio ya tiene un tipo por color, 12 (`409 MEAL_TYPE_LIMIT_REACHED`). */
  | { status: 'limitReached' }
  /** El rol de la sesión no puede dar de alta tipos (`403 FORBIDDEN`): solo el `ADMIN`. */
  | { status: 'forbidden' }
  | { status: 'unauthenticated' }
  | { status: 'unavailable' };

/**
 * Resultado de cambiar un tipo de comida (su color o si es el predeterminado), ya interpretado por el código de
 * estado y `error.code`.
 */
export type ChangeMealTypeColorOutcome =
  | { status: 'changed'; mealType: MealType }
  /** El servidor rechaza el color (`400 VALIDATION_ERROR`). */
  | { status: 'validationError'; details: FieldError[] }
  /** El tipo ya no existe en el colegio (`404`). */
  | { status: 'notFound' }
  /** Otro tipo del colegio ya usa ese color (`409 MEAL_TYPE_COLOR_IN_USE`). */
  | { status: 'colorInUse' }
  /** El rol de la sesión no puede cambiar el color (`403 FORBIDDEN`): solo el `ADMIN`. */
  | { status: 'forbidden' }
  | { status: 'unauthenticated' }
  | { status: 'unavailable' };

/** Una fecha en texto que `Date` entiende: si no, la interfaz podría mostrar «Invalid Date». */
function isDateText(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

function isMealType(value: unknown): value is MealType {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.color === 'string' &&
    (SUBJECT_COLORS as readonly string[]).includes(value.color) &&
    typeof value.isDefault === 'boolean' &&
    isDateText(value.createdAt)
  );
}

async function interpretList(response: Response): Promise<MealTypesOutcome> {
  const body = await readJson(response);

  if (response.status === 200) {
    const mealTypes = isRecord(body) && isRecord(body.data) ? body.data.mealTypes : undefined;
    return Array.isArray(mealTypes) && mealTypes.every(isMealType)
      ? { status: 'loaded', mealTypes }
      : { status: 'unavailable' };
  }
  if (response.status === 401) {
    return { status: 'unauthenticated' };
  }
  if (response.status === 403 && errorCodeOf(body) === 'FORBIDDEN') {
    return { status: 'forbidden' };
  }
  return { status: 'unavailable' };
}

async function interpretCreate(response: Response): Promise<CreateMealTypeOutcome> {
  const body = await readJson(response);
  const code = errorCodeOf(body);

  if (response.status === 201) {
    const mealType = isRecord(body) && isRecord(body.data) ? body.data.mealType : undefined;
    return isMealType(mealType) ? { status: 'created', mealType } : { status: 'unavailable' };
  }
  if (response.status === 400 && code === 'VALIDATION_ERROR') {
    const details = fieldErrorsOf(body);
    return details ? { status: 'validationError', details } : { status: 'unavailable' };
  }
  if (response.status === 401) {
    return { status: 'unauthenticated' };
  }
  if (response.status === 403 && code === 'FORBIDDEN') {
    return { status: 'forbidden' };
  }
  if (response.status === 409 && code === 'MEAL_TYPE_ALREADY_EXISTS') {
    return { status: 'alreadyExists' };
  }
  if (response.status === 409 && code === 'MEAL_TYPE_LIMIT_REACHED') {
    return { status: 'limitReached' };
  }
  return { status: 'unavailable' };
}

async function interpretChangeColor(response: Response): Promise<ChangeMealTypeColorOutcome> {
  const body = await readJson(response);
  const code = errorCodeOf(body);

  if (response.status === 200) {
    const mealType = isRecord(body) && isRecord(body.data) ? body.data.mealType : undefined;
    return isMealType(mealType) ? { status: 'changed', mealType } : { status: 'unavailable' };
  }
  if (response.status === 400 && code === 'VALIDATION_ERROR') {
    const details = fieldErrorsOf(body);
    return details ? { status: 'validationError', details } : { status: 'unavailable' };
  }
  if (response.status === 401) {
    return { status: 'unauthenticated' };
  }
  if (response.status === 403 && code === 'FORBIDDEN') {
    return { status: 'forbidden' };
  }
  if (response.status === 404) {
    return { status: 'notFound' };
  }
  if (response.status === 409 && code === 'MEAL_TYPE_COLOR_IN_USE') {
    return { status: 'colorInUse' };
  }
  return { status: 'unavailable' };
}

/** `PATCH /api/meal-types/{id}` con lo que cambia (el color o el predeterminado). Nunca rechaza. */
async function patch(
  authorizedFetch: AuthorizedFetch,
  id: string,
  changes: { color: MealTypeColor } | { isDefault: boolean },
): Promise<ChangeMealTypeColorOutcome> {
  try {
    return await interpretChangeColor(
      await authorizedFetch(`/api/meal-types/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(changes),
      }),
    );
  } catch {
    return { status: 'unavailable' };
  }
}

export const mealTypesService = {
  /** Pide los tipos de comida del colegio con `GET /api/meal-types` (solo el `ADMIN`). Nunca rechaza. */
  async list(authorizedFetch: AuthorizedFetch): Promise<MealTypesOutcome> {
    try {
      return await interpretList(await authorizedFetch('/api/meal-types'));
    } catch {
      return { status: 'unavailable' };
    }
  },

  /**
   * Da de alta un tipo de comida con `POST /api/meal-types` (solo el `ADMIN`): solo envía el nombre, nunca
   * el colegio. Nunca rechaza.
   */
  async create(authorizedFetch: AuthorizedFetch, name: string): Promise<CreateMealTypeOutcome> {
    try {
      return await interpretCreate(
        await authorizedFetch('/api/meal-types', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name }),
        }),
      );
    } catch {
      return { status: 'unavailable' };
    }
  },

  /**
   * Cambia el color de un tipo de comida con `PATCH /api/meal-types/{id}` (solo el `ADMIN`): solo envía el
   * color, nunca el nombre ni el colegio. Nunca rechaza.
   */
  async changeColor(
    authorizedFetch: AuthorizedFetch,
    id: string,
    color: MealTypeColor,
  ): Promise<ChangeMealTypeColorOutcome> {
    return patch(authorizedFetch, id, { color });
  },

  /**
   * Marca o desmarca un tipo de comida como el predeterminado del colegio con `PATCH /api/meal-types/{id}`
   * (solo el `ADMIN`, US-CONFIG-MEALS_e): solo envía `isDefault`. Nunca rechaza.
   */
  async setDefault(
    authorizedFetch: AuthorizedFetch,
    id: string,
    isDefault: boolean,
  ): Promise<ChangeMealTypeColorOutcome> {
    return patch(authorizedFetch, id, { isDefault });
  },
};
