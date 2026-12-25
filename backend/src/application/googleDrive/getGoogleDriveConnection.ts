import {
  connectionStatus,
  type GoogleDriveConnectionStatus,
  type GoogleDriveFolder,
} from '../../domain/googleDrive/connectionStatus.js';
import type { GoogleDriveConnectionRepository } from '../../domain/googleDrive/googleDriveConnectionRepository.js';
import { GoogleGrantInvalid } from '../../domain/googleDrive/googleErrors.js';
import type { Clock } from '../../domain/time/clock.js';
import type { ApplicationLogger } from '../applicationLogger.js';
import type { GoogleDriveGateway } from './googleDriveGateway.js';
import { TokenCipherError, type TokenCipher } from './tokenCipher.js';

export interface GoogleDriveConnectionView {
  status: GoogleDriveConnectionStatus;
  /** Solo con `CONNECTED`; en los demás estados, `null`. */
  accountEmail: string | null;
  folder: GoogleDriveFolder | null;
  connectedAt: Date | null;
}

export interface GetGoogleDriveConnectionDependencies {
  /** Ausente si el despliegue no tiene credenciales de Google. */
  gateway: Pick<GoogleDriveGateway, 'accessToken'> | undefined;
  connectionRepository: Pick<GoogleDriveConnectionRepository, 'find' | 'markInvalid'>;
  tokenCipher: Pick<TokenCipher, 'decrypt'>;
  clock: Pick<Clock, 'now'>;
  logger: ApplicationLogger;
}

export interface GetGoogleDriveConnectionInput {
  /** Colegio de la identidad de la petición, nunca del cliente. */
  schoolId: string;
  actorId: string;
}

const NO_DATA = { accountEmail: null, folder: null, connectedAt: null } as const;

/**
 * Caso de uso: el estado de la conexión del colegio con Google Drive (US-CONFIG-DRIVE). Con una conexión
 * guardada y sin marcar, pide a Google un access token para detectar una revocación hecha desde Google: si
 * Google responde `invalid_grant`, o el token guardado no se puede descifrar (clave rotada), marca la
 * conexión como no válida y responde `INVALID`; si Google no responde, devuelve lo guardado porque no se
 * puede saber. Solo `CONNECTED` lleva la cuenta, la carpeta y la fecha.
 *
 * Registra `GOOGLE_DRIVE_CONNECTION_INVALIDATED` (`reason`: `grant_revoked` o `undecryptable_token`), sin el
 * email, la carpeta ni tokens.
 */
export class GetGoogleDriveConnection {
  constructor(private readonly dependencies: GetGoogleDriveConnectionDependencies) {}

  async execute({
    schoolId,
    actorId,
  }: GetGoogleDriveConnectionInput): Promise<GoogleDriveConnectionView> {
    const { gateway, connectionRepository, tokenCipher, clock, logger } = this.dependencies;

    if (gateway === undefined) {
      return { status: 'NOT_CONFIGURED', ...NO_DATA };
    }
    const connection = await connectionRepository.find(schoolId);
    const status = connectionStatus({ configured: true, connection });
    if (connection === null || status !== 'CONNECTED') {
      return { status, ...NO_DATA };
    }

    const invalidate = async (reason: 'grant_revoked' | 'undecryptable_token') => {
      await connectionRepository.markInvalid(schoolId, clock.now());
      logger.warn(
        {
          event: 'GOOGLE_DRIVE_CONNECTION_INVALIDATED',
          school_id: schoolId,
          actor_id: actorId,
          reason,
        },
        'La conexión con Google Drive ya no es válida',
      );
      return { status: 'INVALID', ...NO_DATA } as const;
    };

    try {
      await gateway.accessToken(tokenCipher.decrypt(connection.refreshTokenCiphertext));
    } catch (error) {
      if (error instanceof TokenCipherError) return invalidate('undecryptable_token');
      if (error instanceof GoogleGrantInvalid) return invalidate('grant_revoked');
      // Google no responde: no se puede saber si el permiso sigue valiendo, así que se devuelve lo guardado.
    }
    return {
      status: 'CONNECTED',
      accountEmail: connection.accountEmail,
      folder: connection.folder,
      connectedAt: connection.connectedAt,
    };
  }
}
