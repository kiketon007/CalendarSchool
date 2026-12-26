import type { GoogleDriveFolder, StoredGoogleDriveConnection } from './connectionStatus.js';

/** La conexión guardada con su token de renovación cifrado; solo los casos de uso que llaman a Google lo leen. */
export interface GoogleDriveConnectionRecord extends StoredGoogleDriveConnection {
  readonly refreshTokenCiphertext: Buffer;
}

/** Lo que se guarda al conectar: la cuenta, el token cifrado y la carpeta elegida (si hubo). */
export interface NewGoogleDriveConnection {
  readonly schoolId: string;
  readonly accountEmail: string;
  readonly refreshTokenCiphertext: Buffer;
  readonly folder: GoogleDriveFolder | null;
  readonly connectedById: string;
}

/** Conexión de cada colegio con Google Drive (una como mucho). Todo se filtra por `schoolId`. */
export interface GoogleDriveConnectionRepository {
  find(schoolId: string): Promise<GoogleDriveConnectionRecord | null>;

  /**
   * Guarda o sustituye la conexión del colegio: deja `invalidAt` y la hoja reutilizada en nulo y sella
   * `connectedAt` de nuevo.
   */
  save(connection: NewGoogleDriveConnection): Promise<void>;

  /** Marca la conexión como no válida; sin efecto si no existe o ya lo estaba. */
  markInvalid(schoolId: string, at: Date): Promise<void>;

  /** Borra la conexión; sin efecto si no existe. */
  delete(schoolId: string): Promise<void>;

  /**
   * Recuerda la hoja del comedor (US-COMEDOR-20) comparando y sustituyendo: solo cambia `spreadsheetId` si
   * todavía es `expected` (`null` si aún no había). Devuelve `false` si ya era otra (otra exportación ganó, o
   * se volvió a conectar la cuenta) o si el colegio no tiene conexión; no hay bloqueos mientras se llama a Google.
   */
  replaceSpreadsheet(schoolId: string, expected: string | null, next: string): Promise<boolean>;
}
