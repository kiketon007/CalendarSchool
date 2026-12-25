import type { GoogleDriveConnectionRepository } from '../../domain/googleDrive/googleDriveConnectionRepository.js';
import type { ApplicationLogger } from '../applicationLogger.js';
import type { GoogleDriveGateway } from './googleDriveGateway.js';
import type { TokenCipher } from './tokenCipher.js';

export interface DisconnectGoogleDriveDependencies {
  /** Ausente si el despliegue no tiene credenciales de Google: solo se borra la conexión. */
  gateway: Pick<GoogleDriveGateway, 'revoke'> | undefined;
  connectionRepository: Pick<GoogleDriveConnectionRepository, 'find' | 'delete'>;
  tokenCipher: Pick<TokenCipher, 'decrypt'>;
  logger: ApplicationLogger;
}

export interface DisconnectGoogleDriveInput {
  /** Colegio de la identidad de la petición, nunca del cliente. */
  schoolId: string;
  actorId: string;
}

/**
 * Caso de uso: desconecta la cuenta de Google Drive del colegio (US-CONFIG-DRIVE). Pide a Google que revoque
 * el permiso y borra la conexión; lo importante es no seguir guardando el token, así que si Google no
 * responde, o el token no se puede descifrar, se borra igualmente. Es idempotente: sin conexión no hace
 * nada. Los ficheros del Drive no se tocan. Registra `GOOGLE_DRIVE_DISCONNECTED` solo si había conexión.
 */
export class DisconnectGoogleDrive {
  constructor(private readonly dependencies: DisconnectGoogleDriveDependencies) {}

  async execute({ schoolId, actorId }: DisconnectGoogleDriveInput): Promise<void> {
    const { gateway, connectionRepository, tokenCipher, logger } = this.dependencies;

    const connection = await connectionRepository.find(schoolId);
    if (connection === null) return;

    if (gateway !== undefined) {
      try {
        await gateway.revoke(tokenCipher.decrypt(connection.refreshTokenCiphertext));
      } catch {
        // Google no responde o el token no se puede descifrar: se sigue, solo importa dejar de guardarlo.
      }
    }
    await connectionRepository.delete(schoolId);
    logger.info(
      { event: 'GOOGLE_DRIVE_DISCONNECTED', school_id: schoolId, actor_id: actorId },
      'Cuenta de Google Drive desconectada',
    );
  }
}
