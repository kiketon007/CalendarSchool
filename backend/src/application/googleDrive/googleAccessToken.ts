import type { GoogleDriveConnectionRepository } from '../../domain/googleDrive/googleDriveConnectionRepository.js';
import {
  GoogleDriveConnectionInvalid,
  GoogleGrantInvalid,
} from '../../domain/googleDrive/googleErrors.js';
import type { Clock } from '../../domain/time/clock.js';
import type { ApplicationLogger } from '../applicationLogger.js';
import type { GoogleDriveGateway } from './googleDriveGateway.js';
import { TokenCipherError, type TokenCipher } from './tokenCipher.js';

export interface GoogleAccessTokenDependencies {
  gateway: Pick<GoogleDriveGateway, 'accessToken'>;
  connectionRepository: Pick<GoogleDriveConnectionRepository, 'markInvalid'>;
  tokenCipher: Pick<TokenCipher, 'decrypt'>;
  clock: Pick<Clock, 'now'>;
  logger: ApplicationLogger;
}

export interface GoogleAccessTokenInput {
  /** Colegio de la identidad de la petición, nunca del cliente. */
  schoolId: string;
  actorId: string;
  /** El token de renovación guardado, todavía cifrado. */
  refreshTokenCiphertext: Buffer;
  /** Plazo conjunto de quien llama; se combina con el límite propio de la pasarela. */
  signal?: AbortSignal;
}

/**
 * Pide a Google un access token de corta vida con el token de renovación guardado del colegio. Si el token
 * guardado no se puede descifrar (clave rotada) o Google responde `invalid_grant` (permiso revocado),
 * marca la conexión como no válida, registra `GOOGLE_DRIVE_CONNECTION_INVALIDATED` (`reason`:
 * `undecryptable_token` o `grant_revoked`, sin el email, la carpeta ni tokens) y lanza
 * `GoogleDriveConnectionInvalid`. Si Google no responde, deja pasar `GoogleUnavailable`: no se sabe si el
 * permiso sigue valiendo y no se marca nada.
 */
export async function googleAccessTokenFor(
  dependencies: GoogleAccessTokenDependencies,
  { schoolId, actorId, refreshTokenCiphertext, signal }: GoogleAccessTokenInput,
): Promise<string> {
  const { gateway, connectionRepository, tokenCipher, clock, logger } = dependencies;

  const invalidate = async (reason: 'grant_revoked' | 'undecryptable_token'): Promise<never> => {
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
    throw new GoogleDriveConnectionInvalid();
  };

  let refreshToken: string;
  try {
    refreshToken = tokenCipher.decrypt(refreshTokenCiphertext);
  } catch (error) {
    if (error instanceof TokenCipherError) return invalidate('undecryptable_token');
    throw error;
  }
  try {
    return await gateway.accessToken(refreshToken, signal);
  } catch (error) {
    if (error instanceof GoogleGrantInvalid) return invalidate('grant_revoked');
    throw error;
  }
}
