import { GoogleDriveNotConfigured } from '../../domain/googleDrive/googleErrors.js';
import type { GoogleOAuthStateRepository } from '../../domain/googleDrive/googleOAuthStateRepository.js';
import type { Clock } from '../../domain/time/clock.js';
import type { IdGenerator } from '../registration/idGenerator.js';
import type { SecretTokenGenerator } from '../tokens/secretTokenGenerator.js';
import type { GoogleDriveGateway } from './googleDriveGateway.js';

/** Tiempo que tiene el administrador para volver de Google con el `state` que se le dio. */
export const GOOGLE_STATE_TTL_MS = 10 * 60 * 1000;

export interface StartGoogleDriveAuthorizationDependencies {
  /** Ausente si el despliegue no tiene credenciales de Google. */
  gateway: Pick<GoogleDriveGateway, 'authorizationUrl'> | undefined;
  stateRepository: Pick<GoogleOAuthStateRepository, 'create'>;
  secretTokenGenerator: SecretTokenGenerator;
  idGenerator: IdGenerator;
  clock: Pick<Clock, 'now'>;
}

export interface StartGoogleDriveAuthorizationInput {
  /** Colegio de la identidad de la petición, nunca del cliente. */
  schoolId: string;
  /** Administrador que conecta, de la identidad de la petición. */
  actorId: string;
}

/**
 * Caso de uso: empieza la autorización con Google (US-CONFIG-DRIVE). Guarda un `state` aleatorio de un solo
 * uso —solo su SHA-256, con el colegio, el usuario y 10 minutos de vida— y devuelve la URL de Google a la
 * que el navegador debe ir. Sin pasarela en el despliegue lanza `GoogleDriveNotConfigured` (`409`) y no
 * guarda nada.
 */
export class StartGoogleDriveAuthorization {
  constructor(private readonly dependencies: StartGoogleDriveAuthorizationDependencies) {}

  async execute({
    schoolId,
    actorId,
  }: StartGoogleDriveAuthorizationInput): Promise<{ authorizationUrl: string }> {
    const { gateway, stateRepository, secretTokenGenerator, idGenerator, clock } =
      this.dependencies;
    if (gateway === undefined) {
      throw new GoogleDriveNotConfigured();
    }

    const state = secretTokenGenerator.generate();
    await stateRepository.create({
      id: idGenerator.generate(),
      stateHash: state.hash,
      schoolId,
      userId: actorId,
      expiresAt: new Date(clock.now().getTime() + GOOGLE_STATE_TTL_MS),
    });
    return { authorizationUrl: gateway.authorizationUrl(state.token) };
  }
}
