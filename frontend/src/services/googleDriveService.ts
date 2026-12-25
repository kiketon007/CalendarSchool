import type { components } from '../api/generated/schema';
import type { AuthorizedFetch } from '../session/authorizedFetch';
import { errorCodeOf, isRecord, readJson } from './httpResponse';

export type GoogleDriveConnection = components['schemas']['GoogleDriveConnection'];
export type GoogleDriveConnectionStatus = GoogleDriveConnection['status'];

const STATUSES: readonly GoogleDriveConnectionStatus[] = [
  'NOT_CONFIGURED',
  'DISCONNECTED',
  'CONNECTED',
  'INVALID',
];

/** Resultado de consultar la conexión, ya interpretado: la interfaz decide según el estado. */
export type GoogleDriveOutcome =
  | { status: 'loaded'; connection: GoogleDriveConnection }
  /** El rol de la sesión no puede verla (`403 FORBIDDEN`): solo el `ADMIN`. */
  | { status: 'forbidden' }
  /** La sesión ya no es válida (tras haber intentado renovarla). */
  | { status: 'unauthenticated' }
  | { status: 'unavailable' };

/** Resultado de empezar la autorización con Google. */
export type AuthorizeGoogleDriveOutcome =
  | { status: 'started'; authorizationUrl: string }
  /** El despliegue no tiene credenciales de Google (`409 GOOGLE_DRIVE_NOT_CONFIGURED`). */
  | { status: 'notConfigured' }
  | { status: 'forbidden' }
  | { status: 'unauthenticated' }
  | { status: 'unavailable' };

/** Resultado de desconectar la cuenta (`204`). */
export type DisconnectGoogleDriveOutcome =
  | { status: 'disconnected' }
  | { status: 'forbidden' }
  | { status: 'unauthenticated' }
  | { status: 'unavailable' };

/** Una fecha en texto que `Date` entiende: si no, la interfaz podría mostrar «Invalid Date». */
function isDateText(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

function isConnection(value: unknown): value is GoogleDriveConnection {
  if (!isRecord(value)) return false;
  const { status, accountEmail, folder, connectedAt } = value;
  return (
    (STATUSES as readonly unknown[]).includes(status) &&
    (accountEmail === null || typeof accountEmail === 'string') &&
    (folder === null ||
      (isRecord(folder) && typeof folder.id === 'string' && typeof folder.name === 'string')) &&
    (connectedAt === null || isDateText(connectedAt))
  );
}

/**
 * Solo se navega a una URL `https` o del propio origen (la de la pasarela falsa, fuera de producción): nunca a
 * un esquema como `javascript:` ni a un `http` ajeno que llegara en la respuesta.
 */
function isSafeNavigationUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !URL.canParse(value)) {
    return false;
  }
  const url = new URL(value);
  return url.protocol === 'https:' || url.origin === window.location.origin;
}

/** Los resultados que comparten todas las operaciones: sesión, rol y fallos. */
async function interpretCommon(response: Response) {
  if (response.status === 401) {
    return { status: 'unauthenticated' } as const;
  }
  if (response.status === 403 && errorCodeOf(await readJson(response)) === 'FORBIDDEN') {
    return { status: 'forbidden' } as const;
  }
  return { status: 'unavailable' } as const;
}

export const googleDriveService = {
  /** Pide la conexión del colegio con `GET /api/google-drive` (solo el `ADMIN`). Nunca rechaza. */
  async get(authorizedFetch: AuthorizedFetch): Promise<GoogleDriveOutcome> {
    try {
      const response = await authorizedFetch('/api/google-drive');
      if (response.status === 200) {
        const body = await readJson(response);
        const connection = isRecord(body) && isRecord(body.data) ? body.data.connection : undefined;
        return isConnection(connection)
          ? { status: 'loaded', connection }
          : { status: 'unavailable' };
      }
      return await interpretCommon(response);
    } catch {
      return { status: 'unavailable' };
    }
  },

  /**
   * Empieza la autorización con `POST /api/google-drive/authorization` (solo el `ADMIN`): devuelve la URL de
   * Google a la que hay que ir. Nunca rechaza.
   */
  async authorize(authorizedFetch: AuthorizedFetch): Promise<AuthorizeGoogleDriveOutcome> {
    try {
      const response = await authorizedFetch('/api/google-drive/authorization', {
        method: 'POST',
      });
      if (response.status === 200) {
        const body = await readJson(response);
        const url = isRecord(body) && isRecord(body.data) ? body.data.authorizationUrl : undefined;
        return isSafeNavigationUrl(url)
          ? { status: 'started', authorizationUrl: url }
          : { status: 'unavailable' };
      }
      if (response.status === 409) {
        return errorCodeOf(await readJson(response)) === 'GOOGLE_DRIVE_NOT_CONFIGURED'
          ? { status: 'notConfigured' }
          : { status: 'unavailable' };
      }
      return await interpretCommon(response);
    } catch {
      return { status: 'unavailable' };
    }
  },

  /** Desconecta la cuenta con `DELETE /api/google-drive` (solo el `ADMIN`). Nunca rechaza. */
  async disconnect(authorizedFetch: AuthorizedFetch): Promise<DisconnectGoogleDriveOutcome> {
    try {
      const response = await authorizedFetch('/api/google-drive', { method: 'DELETE' });
      if (response.status === 204) {
        return { status: 'disconnected' };
      }
      return await interpretCommon(response);
    } catch {
      return { status: 'unavailable' };
    }
  },
};
