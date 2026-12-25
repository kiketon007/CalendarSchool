import { GoogleGrantInvalid, GoogleUnavailable } from '../../domain/googleDrive/googleErrors.js';
import type { GoogleDriveConnectionRepository } from '../../domain/googleDrive/googleDriveConnectionRepository.js';
import type { GoogleOAuthStateRepository } from '../../domain/googleDrive/googleOAuthStateRepository.js';
import type { Clock } from '../../domain/time/clock.js';
import type { ApplicationLogger } from '../applicationLogger.js';
import type { SecretTokenGenerator } from '../tokens/secretTokenGenerator.js';
import type { GoogleDriveGateway } from './googleDriveGateway.js';
import type { TokenCipher } from './tokenCipher.js';

/** Qué ve la persona al volver de Google: el valor de `?googleDrive=` de `/configuracion`. */
export type GoogleDriveAuthorizationResult =
  'connected' | 'noFolder' | 'cancelled' | 'expired' | 'failed';

/** Comprueba, con el estado actual, que el usuario sigue siendo administrador activo de su colegio. */
export interface ActiveAdminChecker {
  isActiveAdmin(schoolId: string, userId: string): Promise<boolean>;
}

export interface CompleteGoogleDriveAuthorizationDependencies {
  /** Ausente si el despliegue no tiene credenciales de Google. */
  gateway: Pick<GoogleDriveGateway, 'exchangeCode' | 'accountEmail' | 'folder'> | undefined;
  stateRepository: Pick<GoogleOAuthStateRepository, 'consume'>;
  connectionRepository: Pick<GoogleDriveConnectionRepository, 'save'>;
  adminChecker: ActiveAdminChecker;
  secretTokenGenerator: Pick<SecretTokenGenerator, 'hash'>;
  tokenCipher: Pick<TokenCipher, 'encrypt'>;
  clock: Pick<Clock, 'now'>;
  logger: ApplicationLogger;
}

/** Parámetros del retorno de Google tal como llegaron en la URL. */
export interface GoogleDriveCallbackInput {
  state?: string | undefined;
  code?: string | undefined;
  error?: string | undefined;
  /** Identificadores de lo elegido en el selector, separados por comas. */
  pickedFileIds?: string | undefined;
}

/**
 * Caso de uso: termina la autorización cuando Google redirige de vuelta (US-CONFIG-DRIVE). Es público: la
 * identidad sale del `state`, que se consume de forma atómica (un solo uso, 10 minutos). Orden: `state` →
 * el usuario sigue siendo administrador activo → el usuario canceló → intercambio del código → email de la
 * cuenta → carpeta elegida (si no hay o no es una carpeta, se conecta sin carpeta) → guardar la conexión
 * con el token cifrado. Nunca lanza por un fallo de Google: devuelve `failed` sin guardar nada; un fallo de
 * la base de datos sí se propaga (el router lo convierte en `failed`).
 *
 * Eventos: `GOOGLE_DRIVE_CONNECTED` (`has_folder`) y `GOOGLE_DRIVE_CONNECTION_REJECTED` con `reason`
 * (`cancelled`, `expired_state`, `not_admin`, `exchange_failed`, `google_unavailable`). Nunca el email, la
 * carpeta, el código, el `state` ni tokens.
 */
export class CompleteGoogleDriveAuthorization {
  constructor(private readonly dependencies: CompleteGoogleDriveAuthorizationDependencies) {}

  async execute(input: GoogleDriveCallbackInput): Promise<GoogleDriveAuthorizationResult> {
    const {
      gateway,
      stateRepository,
      connectionRepository,
      adminChecker,
      secretTokenGenerator,
      tokenCipher,
      clock,
      logger,
    } = this.dependencies;

    if (gateway === undefined) {
      logger.warn(
        { event: 'GOOGLE_DRIVE_CONNECTION_REJECTED', reason: 'google_unavailable' },
        'Conexión con Google Drive rechazada: el despliegue no tiene credenciales de Google',
      );
      return 'failed';
    }

    const rejectExpired = (reason: 'expired_state' | 'not_admin', who?: Who) => {
      logger.warn(
        { event: 'GOOGLE_DRIVE_CONNECTION_REJECTED', ...who, reason },
        'Conexión con Google Drive rechazada: la autorización no es válida',
      );
      return 'expired' as const;
    };

    if (input.state === undefined || input.state === '') {
      return rejectExpired('expired_state');
    }
    const consumed = await stateRepository.consume(
      secretTokenGenerator.hash(input.state),
      clock.now(),
    );
    if (consumed === null) {
      return rejectExpired('expired_state');
    }
    const who: Who = { school_id: consumed.schoolId, actor_id: consumed.userId };

    if (!(await adminChecker.isActiveAdmin(consumed.schoolId, consumed.userId))) {
      return rejectExpired('not_admin', who);
    }

    if (input.error === 'access_denied') {
      logger.info(
        { event: 'GOOGLE_DRIVE_CONNECTION_REJECTED', ...who, reason: 'cancelled' },
        'Conexión con Google Drive cancelada por la persona',
      );
      return 'cancelled';
    }
    if (input.error !== undefined || input.code === undefined || input.code === '') {
      return this.failed(who, 'exchange_failed');
    }

    let connection;
    try {
      const { refreshToken, accessToken } = await gateway.exchangeCode(input.code);
      const accountEmail = await gateway.accountEmail(accessToken);
      const pickedId = input.pickedFileIds?.split(',')[0]?.trim();
      const item =
        pickedId === undefined || pickedId === ''
          ? null
          : await gateway.folder(accessToken, pickedId);
      connection = {
        schoolId: consumed.schoolId,
        accountEmail,
        refreshTokenCiphertext: tokenCipher.encrypt(refreshToken),
        folder: item?.isFolder === true ? { id: item.id, name: item.name } : null,
        connectedById: consumed.userId,
      };
    } catch (error) {
      if (error instanceof GoogleGrantInvalid) return this.failed(who, 'exchange_failed');
      if (error instanceof GoogleUnavailable) return this.failed(who, 'google_unavailable');
      throw error;
    }

    await connectionRepository.save(connection);
    logger.info(
      { event: 'GOOGLE_DRIVE_CONNECTED', ...who, has_folder: connection.folder !== null },
      'Cuenta de Google Drive conectada',
    );
    return connection.folder === null ? 'noFolder' : 'connected';
  }

  private failed(who: Who, reason: 'exchange_failed' | 'google_unavailable') {
    this.dependencies.logger.warn(
      { event: 'GOOGLE_DRIVE_CONNECTION_REJECTED', ...who, reason },
      'Conexión con Google Drive rechazada: Google no completó la autorización',
    );
    return 'failed' as const;
  }
}

interface Who {
  school_id: string;
  actor_id: string;
}
