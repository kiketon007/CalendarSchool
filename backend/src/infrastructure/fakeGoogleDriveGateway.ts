import type {
  GoogleDriveGateway,
  GoogleDriveItem,
} from '../application/googleDrive/googleDriveGateway.js';
import type { SheetCell } from '../domain/dining/diningDaySheet.js';
import {
  GoogleFileNotFound,
  GoogleGrantInvalid,
  GoogleUnavailable,
} from '../domain/googleDrive/googleErrors.js';

const REVOKED_REFRESH_TOKEN = 'fake-revoked-refresh-token';

/** La carpeta que elige la autorización falsa y donde se pueden crear hojas. */
const FAKE_FOLDER = 'fake-folder';
/** Se conecta bien, pero para la exportación la carpeta ya no existe. */
const MISSING_FOLDER = 'fake-folder-missing';
/** Se conecta bien, pero toda llamada sobre ella falla como si Google no respondiera. */
const UNAVAILABLE_FOLDER = 'fake-folder-unavailable';

/** Una hoja de cálculo de la pasarela falsa, con lo último que se escribió en su primera pestaña. */
export interface FakeSpreadsheet {
  readonly id: string;
  readonly title: string;
  readonly folderId: string;
  readonly rows: readonly (readonly SheetCell[])[];
  readonly trashed: boolean;
}

/**
 * Pasarela de Google falsa, sin red, para desarrollo, tests y E2E (como `FakeCaptchaVerifier`): nunca debe
 * llegar a producción, donde `createGoogleDriveGateway` no la elige. La URL de autorización vuelve directa
 * al retorno propio con un código y una carpeta falsos, así que el flujo entero se recorre sin salir de la
 * aplicación. Códigos: `fake-invalid-grant` y `fake-unavailable` hacen fallar el intercambio y
 * `fake-revoked` conecta pero hace que la renovación siguiente responda que el permiso ya no vale. Las
 * carpetas `fake-folder-missing` y `fake-folder-unavailable` (en `picked_file_ids` del retorno) conectan
 * bien y fallan al exportar. Las hojas viven en memoria y `spreadsheets` deja leer a los tests lo escrito.
 */
export class FakeGoogleDriveGateway implements GoogleDriveGateway {
  /** Las hojas creadas, por id, con lo último escrito en ellas. */
  readonly spreadsheets = new Map<string, FakeSpreadsheet>();
  private spreadsheetCount = 0;

  constructor(private readonly appOrigin: string) {}

  authorizationUrl(state: string): string {
    const url = new URL('/api/google-drive/oauth/callback', this.appOrigin);
    url.search = new URLSearchParams({
      state,
      code: 'fake-code',
      picked_file_ids: FAKE_FOLDER,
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

  accessToken(refreshToken: string, signal?: AbortSignal): Promise<string> {
    if (signal?.aborted) return Promise.reject(new GoogleUnavailable());
    if (refreshToken === REVOKED_REFRESH_TOKEN) return Promise.reject(new GoogleGrantInvalid());
    return Promise.resolve('fake-access-token');
  }

  accountEmail(_accessToken: string): Promise<string> {
    return Promise.resolve('cuenta.falsa@example.com');
  }

  folder(_accessToken: string, id: string): Promise<GoogleDriveItem | null> {
    if (id === FAKE_FOLDER || id === MISSING_FOLDER || id === UNAVAILABLE_FOLDER) {
      return Promise.resolve({ id, name: 'Carpeta de prueba', isFolder: true });
    }
    if (id === 'fake-file')
      return Promise.resolve({ id, name: 'Fichero de prueba', isFolder: false });
    return Promise.resolve(null);
  }

  revoke(_refreshToken: string): Promise<void> {
    return Promise.resolve();
  }

  fileState(
    _accessToken: string,
    id: string,
    signal?: AbortSignal,
  ): Promise<'AVAILABLE' | 'MISSING'> {
    if (signal?.aborted || id === UNAVAILABLE_FOLDER) {
      return Promise.reject(new GoogleUnavailable());
    }
    if (id === FAKE_FOLDER) return Promise.resolve('AVAILABLE');
    const spreadsheet = this.spreadsheets.get(id);
    return Promise.resolve(
      spreadsheet !== undefined && !spreadsheet.trashed ? 'AVAILABLE' : 'MISSING',
    );
  }

  createSpreadsheet(
    _accessToken: string,
    spreadsheet: { title: string; folderId: string },
    signal?: AbortSignal,
  ): Promise<string> {
    if (signal?.aborted || spreadsheet.folderId === UNAVAILABLE_FOLDER) {
      return Promise.reject(new GoogleUnavailable());
    }
    if (spreadsheet.folderId !== FAKE_FOLDER) return Promise.reject(new GoogleFileNotFound());
    this.spreadsheetCount += 1;
    const id = `fake-sheet-${this.spreadsheetCount}`;
    this.spreadsheets.set(id, {
      id,
      title: spreadsheet.title,
      folderId: spreadsheet.folderId,
      rows: [],
      trashed: false,
    });
    return Promise.resolve(id);
  }

  writeFirstSheet(
    _accessToken: string,
    spreadsheetId: string,
    rows: readonly (readonly SheetCell[])[],
    signal?: AbortSignal,
  ): Promise<void> {
    if (signal?.aborted) return Promise.reject(new GoogleUnavailable());
    const spreadsheet = this.spreadsheets.get(spreadsheetId);
    if (spreadsheet === undefined) return Promise.reject(new GoogleFileNotFound());
    this.spreadsheets.set(spreadsheetId, { ...spreadsheet, rows: rows.map((row) => [...row]) });
    return Promise.resolve();
  }

  deleteFile(_accessToken: string, id: string, signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) return Promise.reject(new GoogleUnavailable());
    this.spreadsheets.delete(id);
    return Promise.resolve();
  }

  /** Para los tests: envía una hoja a la papelera, como hace quien la borra desde Drive. */
  trash(id: string): void {
    const spreadsheet = this.spreadsheets.get(id);
    if (spreadsheet !== undefined) this.spreadsheets.set(id, { ...spreadsheet, trashed: true });
  }
}
