/** Una carpeta (o fichero) de Google Drive tal como la devuelve `files.get`. */
export interface GoogleDriveItem {
  id: string;
  name: string;
  isFolder: boolean;
}

/**
 * Puerto con las llamadas a Google que necesita la conexión de un colegio (US-CONFIG-DRIVE). Solo se usa el
 * permiso `drive.file`. Los métodos lanzan `GoogleGrantInvalid` si Google rechaza el permiso y
 * `GoogleUnavailable` si no responde; nunca incluyen tokens, códigos ni emails en el error.
 */
export interface GoogleDriveGateway {
  /** URL de autorización a la que el navegador va en la misma pestaña, con el selector de carpeta. */
  authorizationUrl(state: string): string;

  /** Cambia el código de la autorización por el token de renovación y un access token de corta vida. */
  exchangeCode(code: string): Promise<{ refreshToken: string; accessToken: string }>;

  /** Pide un access token de corta vida con el token de renovación. */
  accessToken(refreshToken: string): Promise<string>;

  accountEmail(accessToken: string): Promise<string>;

  /** La carpeta o fichero `id`, o `null` si no existe o la aplicación no puede verlo. */
  folder(accessToken: string, id: string): Promise<GoogleDriveItem | null>;

  /** Revoca el permiso. Un token ya revocado no es un error. */
  revoke(refreshToken: string): Promise<void>;
}
