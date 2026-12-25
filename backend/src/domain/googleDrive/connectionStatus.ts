export type GoogleDriveConnectionStatus =
  'NOT_CONFIGURED' | 'DISCONNECTED' | 'CONNECTED' | 'INVALID';

export interface GoogleDriveFolder {
  id: string;
  name: string;
}

/** Lo que se guarda de la conexión de un colegio; el token de renovación no sale del repositorio. */
export interface StoredGoogleDriveConnection {
  schoolId: string;
  accountEmail: string;
  folder: GoogleDriveFolder | null;
  /** Hoja que reutiliza la exportación (US-COMEDOR-20); nula hasta la primera. */
  spreadsheetId: string | null;
  /** Instante en que Google dijo que el permiso ya no vale; nulo mientras la conexión es válida. */
  invalidAt: Date | null;
  connectedAt: Date;
}

/** El estado que ve el administrador: sin pasarela manda `NOT_CONFIGURED`; después, lo guardado. */
export function connectionStatus(input: {
  configured: boolean;
  connection: StoredGoogleDriveConnection | null;
}): GoogleDriveConnectionStatus {
  if (!input.configured) return 'NOT_CONFIGURED';
  if (input.connection === null) return 'DISCONNECTED';
  return input.connection.invalidAt === null ? 'CONNECTED' : 'INVALID';
}
