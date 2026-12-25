import type { GoogleDriveGateway } from '../application/googleDrive/googleDriveGateway.js';
import type { AppConfig } from './config.js';
import { FakeGoogleDriveGateway } from './fakeGoogleDriveGateway.js';
import { HttpGoogleDriveGateway } from './httpGoogleDriveGateway.js';

/** Ruta del retorno de Google, bajo el origen de la aplicación (CloudFront reenvía `/api/*`). */
export const GOOGLE_DRIVE_CALLBACK_PATH = '/api/google-drive/oauth/callback';

/**
 * Elige la pasarela de Google del despliegue: la real con las tres variables, la falsa sin ellas fuera de
 * producción y ninguna en producción (la sección dice «no disponible»), como `createCaptchaVerifier`.
 */
export function createGoogleDriveGateway(
  config: Pick<AppConfig, 'googleDrive' | 'nodeEnv' | 'appOrigin'>,
): GoogleDriveGateway | undefined {
  if (config.googleDrive !== undefined) {
    return new HttpGoogleDriveGateway({
      clientId: config.googleDrive.clientId,
      clientSecret: config.googleDrive.clientSecret,
      redirectUri: `${config.appOrigin}${GOOGLE_DRIVE_CALLBACK_PATH}`,
    });
  }
  return config.nodeEnv === 'production' ? undefined : new FakeGoogleDriveGateway(config.appOrigin);
}
