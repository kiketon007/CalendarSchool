import type {
  GoogleDriveGateway,
  GoogleDriveItem,
} from '../application/googleDrive/googleDriveGateway.js';
import { GoogleGrantInvalid, GoogleUnavailable } from '../domain/googleDrive/googleErrors.js';

const REVOKED_REFRESH_TOKEN = 'fake-revoked-refresh-token';

/**
 * Pasarela de Google falsa, sin red, para desarrollo, tests y E2E (como `FakeCaptchaVerifier`): nunca debe
 * llegar a producción, donde `createGoogleDriveGateway` no la elige. La URL de autorización vuelve directa
 * al retorno propio con un código y una carpeta falsos, así que el flujo entero se recorre sin salir de la
 * aplicación. Códigos: `fake-invalid-grant` y `fake-unavailable` hacen fallar el intercambio y
 * `fake-revoked` conecta pero hace que la renovación siguiente responda que el permiso ya no vale.
 */
export class FakeGoogleDriveGateway implements GoogleDriveGateway {
  constructor(private readonly appOrigin: string) {}

  authorizationUrl(state: string): string {
    const url = new URL('/api/google-drive/oauth/callback', this.appOrigin);
    url.search = new URLSearchParams({
      state,
      code: 'fake-code',
      picked_file_ids: 'fake-folder',
    }).toString();
    return url.toString();
  }

  exchangeCode(code: string): Promise<{ refreshToken: string; accessToken: string }> {
    if (code === 'fake-invalid-grant') return Promise.reject(new GoogleGrantInvalid());
    if (code === 'fake-unavailable') return Promise.reject(new GoogleUnavailable());
    return Promise.resolve({
      refreshToken: code === 'fake-revoked' ? REVOKED_REFRESH_TOKEN : 'fake-refresh-token',
      accessToken: 'fake-access-token',
    });
  }

  accessToken(refreshToken: string): Promise<string> {
    if (refreshToken === REVOKED_REFRESH_TOKEN) return Promise.reject(new GoogleGrantInvalid());
    return Promise.resolve('fake-access-token');
  }

  accountEmail(_accessToken: string): Promise<string> {
    return Promise.resolve('cuenta.falsa@example.com');
  }

  folder(_accessToken: string, id: string): Promise<GoogleDriveItem | null> {
    if (id === 'fake-folder') {
      return Promise.resolve({ id, name: 'Carpeta de prueba', isFolder: true });
    }
    if (id === 'fake-file')
      return Promise.resolve({ id, name: 'Fichero de prueba', isFolder: false });
    return Promise.resolve(null);
  }

  revoke(_refreshToken: string): Promise<void> {
    return Promise.resolve();
  }
}
