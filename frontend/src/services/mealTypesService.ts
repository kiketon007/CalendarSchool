import type { components } from '../api/generated/schema';
import type { AuthorizedFetch } from '../session/authorizedFetch';
import { errorCodeOf, fieldErrorsOf, isRecord, readJson } from './httpResponse';

export type MealType = components['schemas']['MealType'];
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
  /** El rol de la sesión no puede dar de alta tipos (`403 FORBIDDEN`): solo el `ADMIN`. */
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
  return { status: 'unavailable' };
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
};
