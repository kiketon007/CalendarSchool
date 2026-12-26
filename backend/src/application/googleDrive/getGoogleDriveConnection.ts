import {
  connectionStatus,
  type GoogleDriveConnectionStatus,
  type GoogleDriveFolder,
} from '../../domain/googleDrive/connectionStatus.js';
import type { GoogleDriveConnectionRepository } from '../../domain/googleDrive/googleDriveConnectionRepository.js';
import {
  GoogleDriveConnectionInvalid,
  GoogleUnavailable,
} from '../../domain/googleDrive/googleErrors.js';
import type { Clock } from '../../domain/time/clock.js';
import type { ApplicationLogger } from '../applicationLogger.js';
import { googleAccessTokenFor } from './googleAccessToken.js';
import type { GoogleDriveGateway } from './googleDriveGateway.js';
import type { TokenCipher } from './tokenCipher.js';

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

    try {
      await googleAccessTokenFor(
        { gateway, connectionRepository, tokenCipher, clock, logger },
        { schoolId, actorId, refreshTokenCiphertext: connection.refreshTokenCiphertext },
      );
    } catch (error) {
      if (error instanceof GoogleDriveConnectionInvalid) return { status: 'INVALID', ...NO_DATA };
      // Google no responde: no se puede saber si el permiso sigue valiendo, así que se devuelve lo guardado.
      if (!(error instanceof GoogleUnavailable)) throw error;
    }
    return {
      status: 'CONNECTED',
      accountEmail: connection.accountEmail,
      folder: connection.folder,
      connectedAt: connection.connectedAt,
    };
  }
}
