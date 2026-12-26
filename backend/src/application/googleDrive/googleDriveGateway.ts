import type { SheetCell } from '../../domain/dining/diningDaySheet.js';

/** Una carpeta (o fichero) de Google Drive tal como la devuelve `files.get`. */
export interface GoogleDriveItem {
  id: string;
  name: string;
  isFolder: boolean;
}

/**
 * Puerto con las llamadas a Google que necesita la conexión de un colegio (US-CONFIG-DRIVE). Solo se usa el
 * permiso `drive.file`. Los métodos lanzan `GoogleGrantInvalid` si Google rechaza el permiso y
 * `GoogleUnavailable` si no responde; nunca incluyen tokens, códigos ni emails en el error. Los que reciben
 * un `signal` lo combinan con su propio límite de espera: al abortarse, `GoogleUnavailable`.
 */
export interface GoogleDriveGateway {
  /** URL de autorización a la que el navegador va en la misma pestaña, con el selector de carpeta. */
  authorizationUrl(state: string): string;

  /** Cambia el código de la autorización por el token de renovación y un access token de corta vida. */
  exchangeCode(code: string): Promise<{ refreshToken: string; accessToken: string }>;

  /** Pide un access token de corta vida con el token de renovación. */
  accessToken(refreshToken: string, signal?: AbortSignal): Promise<string>;

  accountEmail(accessToken: string): Promise<string>;

  /** La carpeta o fichero `id`, o `null` si no existe o la aplicación no puede verlo. */
  folder(accessToken: string, id: string): Promise<GoogleDriveItem | null>;

  /** Revoca el permiso. Un token ya revocado no es un error. */
  revoke(refreshToken: string): Promise<void>;

  /**
   * Si el fichero `id` sigue disponible para la aplicación: `MISSING` si no existe, está en la papelera o la
   * cuenta ya no tiene acceso (`404`, `403` o `trashed`).
   */
  fileState(
    accessToken: string,
    id: string,
    signal?: AbortSignal,
  ): Promise<'AVAILABLE' | 'MISSING'>;

  /**
   * Crea en la carpeta `folderId` una hoja de cálculo vacía llamada `title` y devuelve su id. Lanza
   * `GoogleFileNotFound` si la carpeta no existe.
   */
  createSpreadsheet(
    accessToken: string,
    spreadsheet: { title: string; folderId: string },
    signal?: AbortSignal,
  ): Promise<string>;

  /**
   * Sustituye el contenido entero de la primera pestaña de la hoja por `rows` (valores, sin tocar formatos)
   * en **una sola** operación: se aplica entera o no se aplica. Lanza `GoogleFileNotFound` si la hoja no existe.
   */
  writeFirstSheet(
    accessToken: string,
    spreadsheetId: string,
    rows: readonly (readonly SheetCell[])[],
    signal?: AbortSignal,
  ): Promise<void>;

  /** Borra el fichero. Uno que ya no existe no es un error. */
  deleteFile(accessToken: string, id: string, signal?: AbortSignal): Promise<void>;
}
