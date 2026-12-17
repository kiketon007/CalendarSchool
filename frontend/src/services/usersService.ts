import type { components } from '../api/generated/schema';
import type { AuthorizedFetch } from '../session/authorizedFetch';
import { errorCodeOf, fieldErrorsOf, isRecord, readJson } from './httpResponse';

export type SchoolUser = components['schemas']['SchoolUser'];

/** Resultado de pedir la lista de usuarios, ya interpretado: la interfaz decide qué hacer según el estado. */
export type UsersOutcome =
  | { status: 'loaded'; users: SchoolUser[] }
  /** El rol de la sesión en memoria ya no es el de administrador. */
  | { status: 'forbidden' }
  /** La sesión ya no es válida (tras haber intentado renovarla). */
  | { status: 'unauthenticated' }
  | { status: 'unavailable' };

const UNAVAILABLE: UsersOutcome = { status: 'unavailable' };

const TEXT_FIELDS = ['id', 'firstName', 'lastName', 'email', 'createdAt'] as const;

function isDefaultClass(value: unknown): boolean {
  return (
    value === null ||
    (isRecord(value) &&
      typeof value.id === 'string' &&
      typeof value.name === 'string' &&
      typeof value.courseName === 'string')
  );
}

function isSchoolUser(value: unknown): value is SchoolUser {
  return (
    isRecord(value) &&
    TEXT_FIELDS.every((field) => typeof value[field] === 'string') &&
    isDefaultClass(value.defaultClass) &&
    (value.role === 'ADMIN' || value.role === 'MEMBER') &&
    (value.status === 'ACTIVE' || value.status === 'SUSPENDED') &&
    typeof value.passwordResetPending === 'boolean'
  );
}

/** Interpreta la respuesta por su estado y por `error.code`, nunca por el mensaje. */
async function interpret(response: Response): Promise<UsersOutcome> {
  const body = await readJson(response);

  if (response.status === 200) {
    return isRecord(body) && Array.isArray(body.data) && body.data.every(isSchoolUser)
      ? { status: 'loaded', users: body.data }
      : UNAVAILABLE;
  }
  if (response.status === 401) {
    return { status: 'unauthenticated' };
  }
  if (response.status === 403 && errorCodeOf(body) === 'FORBIDDEN') {
    return { status: 'forbidden' };
  }
  return UNAVAILABLE;
}

/**
 * Resultado de una acción sobre un usuario (cambiar el rol, darlo de baja o reactivarlo), ya
 * interpretado por `error.code`: la interfaz decide qué mensaje mostrar según el estado.
 */
export type UserActionOutcome =
  /** La acción terminó (también si no había nada que cambiar): el usuario tal como queda. */
  | { status: 'updated'; user: SchoolUser }
  /** Dejaría el colegio sin ningún administrador activo. */
  | { status: 'lastAdminRequired' }
  | { status: 'cannotSuspendSelf' }
  /** La acción exige un usuario activo y está dado de baja. */
  | { status: 'userNotActive' }
  /** El usuario ya no existe en el colegio (la lista estaba desfasada). */
  | { status: 'notFound' }
  | { status: 'forbidden' }
  | { status: 'unauthenticated' }
  | { status: 'unavailable' };

const CONFLICTS: Record<string, UserActionOutcome> = {
  LAST_ADMIN_REQUIRED: { status: 'lastAdminRequired' },
  CANNOT_SUSPEND_SELF: { status: 'cannotSuspendSelf' },
  USER_NOT_ACTIVE: { status: 'userNotActive' },
};

async function interpretAction(response: Response): Promise<UserActionOutcome> {
  const body = await readJson(response);
  const code = errorCodeOf(body);

  if (response.status === 200) {
    return isRecord(body) && isSchoolUser(body.data)
      ? { status: 'updated', user: body.data }
      : { status: 'unavailable' };
  }
  if (response.status === 401) {
    return { status: 'unauthenticated' };
  }
  if (response.status === 403 && code === 'FORBIDDEN') {
    return { status: 'forbidden' };
  }
  if (response.status === 404 && code === 'NOT_FOUND') {
    return { status: 'notFound' };
  }
  if (response.status === 409 && typeof code === 'string' && Object.hasOwn(CONFLICTS, code)) {
    return CONFLICTS[code] ?? { status: 'unavailable' };
  }
  return { status: 'unavailable' };
}

/** Envía la petición y la interpreta; nunca rechaza (un fallo de red es `unavailable`). */
async function sendAction(
  authorizedFetch: AuthorizedFetch,
  path: string,
  init: RequestInit,
): Promise<UserActionOutcome> {
  try {
    return await interpretAction(await authorizedFetch(path, init));
  } catch {
    // Sin conexión: la interfaz decide cómo seguir, nunca muestra el error técnico.
    return { status: 'unavailable' };
  }
}

/**
 * Resultado de asignar o quitar la clase por defecto de un usuario (US-COMEDOR-8), ya interpretado por
 * `error.code` y por el campo del `400`: la interfaz decide qué mensaje mostrar según el estado.
 */
export type SetDefaultClassOutcome =
  | { status: 'updated'; user: SchoolUser }
  /** La clase ya no existe en el colegio (se borró con el diálogo abierto). */
  | { status: 'classNotFound' }
  /** El usuario ya no existe en el colegio (la lista estaba desfasada). */
  | { status: 'notFound' }
  | { status: 'forbidden' }
  | { status: 'unauthenticated' }
  | { status: 'unavailable' };

async function interpretSetDefaultClass(response: Response): Promise<SetDefaultClassOutcome> {
  const body = await readJson(response);
  const code = errorCodeOf(body);

  if (response.status === 200) {
    return isRecord(body) && isSchoolUser(body.data)
      ? { status: 'updated', user: body.data }
      : { status: 'unavailable' };
  }
  if (response.status === 400 && code === 'VALIDATION_ERROR') {
    const missingClass = fieldErrorsOf(body)?.some(
      (error) => error.field === 'classId' && error.code === 'NOT_FOUND',
    );
    return missingClass === true ? { status: 'classNotFound' } : { status: 'unavailable' };
  }
  if (response.status === 401) {
    return { status: 'unauthenticated' };
  }
  if (response.status === 403 && code === 'FORBIDDEN') {
    return { status: 'forbidden' };
  }
  if (response.status === 404 && code === 'NOT_FOUND') {
    return { status: 'notFound' };
  }
  return { status: 'unavailable' };
}

export type PasswordReset = components['schemas']['PasswordReset'];

/**
 * Resultado de generar el enlace de restablecimiento, ya interpretado. `url` es el enlace completo,
 * que solo existe en esta respuesta.
 */
export type GeneratePasswordResetOutcome =
  | { status: 'created'; passwordReset: PasswordReset; url: string }
  /** El usuario está dado de baja. */
  | { status: 'userNotActive' }
  /** El usuario ya no existe en el colegio (la lista estaba desfasada). */
  | { status: 'notFound' }
  | { status: 'forbidden' }
  | { status: 'unauthenticated' }
  | { status: 'unavailable' };

export type RevokePasswordResetOutcome =
  /** El restablecimiento ya no está pendiente (también si no había ninguno). */
  | { status: 'revoked' }
  | { status: 'notFound' }
  | { status: 'forbidden' }
  | { status: 'unauthenticated' }
  | { status: 'unavailable' };

function isPasswordReset(value: unknown): value is PasswordReset {
  return (
    isRecord(value) &&
    typeof value.userId === 'string' &&
    typeof value.createdAt === 'string' &&
    typeof value.expiresAt === 'string'
  );
}

/** Estados de error comunes a generar y revocar, o `undefined` si la respuesta no es uno de ellos. */
function passwordResetFailure(
  response: Response,
  body: unknown,
): { status: 'forbidden' | 'unauthenticated' | 'notFound' } | undefined {
  const code = errorCodeOf(body);
  if (response.status === 401) {
    return { status: 'unauthenticated' };
  }
  if (response.status === 403 && code === 'FORBIDDEN') {
    return { status: 'forbidden' };
  }
  if (response.status === 404 && code === 'NOT_FOUND') {
    return { status: 'notFound' };
  }
  return undefined;
}

async function interpretGenerate(response: Response): Promise<GeneratePasswordResetOutcome> {
  const body = await readJson(response);

  if (response.status === 201) {
    const data = isRecord(body) ? body.data : undefined;
    return isRecord(data) && isPasswordReset(data.passwordReset) && typeof data.url === 'string'
      ? { status: 'created', passwordReset: data.passwordReset, url: data.url }
      : { status: 'unavailable' };
  }
  if (response.status === 409 && errorCodeOf(body) === 'USER_NOT_ACTIVE') {
    return { status: 'userNotActive' };
  }
  return passwordResetFailure(response, body) ?? { status: 'unavailable' };
}

async function interpretRevoke(response: Response): Promise<RevokePasswordResetOutcome> {
  if (response.status === 204) {
    return { status: 'revoked' };
  }
  return passwordResetFailure(response, await readJson(response)) ?? { status: 'unavailable' };
}

/** Llamadas a la API de usuarios del colegio. Los tipos salen del contrato (`docs/api-spec.yml`). */
export const usersService = {
  /**
   * Genera el enlace de restablecimiento de contraseña de un usuario con
   * `POST /api/users/{id}/password-reset` (solo administradores). Nunca rechaza.
   */
  async generatePasswordReset(
    authorizedFetch: AuthorizedFetch,
    userId: string,
  ): Promise<GeneratePasswordResetOutcome> {
    try {
      return await interpretGenerate(
        await authorizedFetch(`/api/users/${userId}/password-reset`, { method: 'POST' }),
      );
    } catch {
      // Sin conexión: la interfaz decide cómo seguir, nunca muestra el error técnico.
      return { status: 'unavailable' };
    }
  },

  /** Revoca el restablecimiento pendiente de un usuario con `POST /api/users/{id}/password-reset/revoke`. Nunca rechaza. */
  async revokePasswordReset(
    authorizedFetch: AuthorizedFetch,
    userId: string,
  ): Promise<RevokePasswordResetOutcome> {
    try {
      return await interpretRevoke(
        await authorizedFetch(`/api/users/${userId}/password-reset/revoke`, { method: 'POST' }),
      );
    } catch {
      return { status: 'unavailable' };
    }
  },

  /** Cambia el rol de un usuario con `PUT /api/users/{id}/role` (solo administradores). */
  changeRole(
    authorizedFetch: AuthorizedFetch,
    userId: string,
    role: SchoolUser['role'],
  ): Promise<UserActionOutcome> {
    return sendAction(authorizedFetch, `/api/users/${userId}/role`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role }),
    });
  },

  /**
   * Asigna (`classId`) o quita (`null`) la clase por defecto de un usuario con
   * `PUT /api/users/{id}/default-class` (solo administradores). Nunca rechaza.
   */
  async setDefaultClass(
    authorizedFetch: AuthorizedFetch,
    userId: string,
    classId: string | null,
  ): Promise<SetDefaultClassOutcome> {
    try {
      return await interpretSetDefaultClass(
        await authorizedFetch(`/api/users/${userId}/default-class`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ classId }),
        }),
      );
    } catch {
      // Sin conexión: la interfaz decide cómo seguir, nunca muestra el error técnico.
      return { status: 'unavailable' };
    }
  },

  /** Da de baja a un usuario con `POST /api/users/{id}/suspend`; el servidor revoca sus sesiones. */
  suspend(authorizedFetch: AuthorizedFetch, userId: string): Promise<UserActionOutcome> {
    return sendAction(authorizedFetch, `/api/users/${userId}/suspend`, { method: 'POST' });
  },

  /** Reactiva a un usuario dado de baja con `POST /api/users/{id}/reactivate`. */
  reactivate(authorizedFetch: AuthorizedFetch, userId: string): Promise<UserActionOutcome> {
    return sendAction(authorizedFetch, `/api/users/${userId}/reactivate`, { method: 'POST' });
  },

  /**
   * Pide los usuarios del colegio con `GET /api/users` (solo administradores). Nunca rechaza: un
   * fallo de red o una respuesta inesperada se devuelven como `unavailable`.
   */
  async list(authorizedFetch: AuthorizedFetch): Promise<UsersOutcome> {
    try {
      return await interpret(await authorizedFetch('/api/users'));
    } catch {
      // Sin conexión: la interfaz decide cómo seguir, nunca muestra el error técnico.
      return UNAVAILABLE;
    }
  },
};
