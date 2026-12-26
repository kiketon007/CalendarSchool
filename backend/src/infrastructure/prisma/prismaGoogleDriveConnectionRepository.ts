import type {
  GoogleDriveConnectionRecord,
  GoogleDriveConnectionRepository,
  NewGoogleDriveConnection,
} from '../../domain/googleDrive/googleDriveConnectionRepository.js';
import type { PrismaClient } from './createPrismaClient.js';
import { translateDatabaseErrors } from './translateDatabaseErrors.js';

/** Conexiones de los colegios con Google Drive, en PostgreSQL. Todo se filtra por colegio. */
export class PrismaGoogleDriveConnectionRepository implements GoogleDriveConnectionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async find(schoolId: string): Promise<GoogleDriveConnectionRecord | null> {
    const row = await translateDatabaseErrors(() =>
      this.prisma.googleDriveConnection.findUnique({ where: { schoolId } }),
    );
    if (row === null) return null;
    return {
      schoolId: row.schoolId,
      accountEmail: row.accountEmail,
      folder:
        row.folderId !== null && row.folderName !== null
          ? { id: row.folderId, name: row.folderName }
          : null,
      spreadsheetId: row.spreadsheetId,
      invalidAt: row.invalidAt,
      connectedAt: row.connectedAt,
      refreshTokenCiphertext: Buffer.from(row.refreshTokenCiphertext),
    };
  }

  async save(connection: NewGoogleDriveConnection): Promise<void> {
    const data = {
      accountEmail: connection.accountEmail,
      refreshTokenCiphertext: new Uint8Array(connection.refreshTokenCiphertext),
      folderId: connection.folder?.id ?? null,
      folderName: connection.folder?.name ?? null,
      // Una cuenta nueva no reutiliza la hoja de la anterior ni arrastra su marca de no válida.
      spreadsheetId: null,
      invalidAt: null,
      connectedById: connection.connectedById,
    };
    await translateDatabaseErrors(() =>
      this.prisma.googleDriveConnection.upsert({
        where: { schoolId: connection.schoolId },
        create: { schoolId: connection.schoolId, ...data },
        update: { ...data, connectedAt: new Date() },
      }),
    );
  }

  async markInvalid(schoolId: string, at: Date): Promise<void> {
    await translateDatabaseErrors(() =>
      this.prisma.googleDriveConnection.updateMany({
        where: { schoolId, invalidAt: null },
        data: { invalidAt: at },
      }),
    );
  }

  async delete(schoolId: string): Promise<void> {
    await translateDatabaseErrors(() =>
      this.prisma.googleDriveConnection.deleteMany({ where: { schoolId } }),
    );
  }

  async replaceSpreadsheet(
    schoolId: string,
    expected: string | null,
    next: string,
  ): Promise<boolean> {
    // Un solo `UPDATE … WHERE spreadsheet_id IS NOT DISTINCT FROM expected`: con dos a la vez, el segundo espera
    // el bloqueo de la fila, vuelve a evaluar el filtro con lo que dejó el primero y no actualiza nada.
    const { count } = await translateDatabaseErrors(() =>
      this.prisma.googleDriveConnection.updateMany({
        where: { schoolId, spreadsheetId: expected },
        data: { spreadsheetId: next },
      }),
    );
    return count > 0;
  }
}
