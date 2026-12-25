import type {
  ConsumedGoogleOAuthState,
  GoogleOAuthStateRepository,
  NewGoogleOAuthState,
} from '../../domain/googleDrive/googleOAuthStateRepository.js';
import type { PrismaClient } from './createPrismaClient.js';
import { translateDatabaseErrors } from './translateDatabaseErrors.js';

/** `state` de las autorizaciones de Google, en PostgreSQL. */
export class PrismaGoogleOAuthStateRepository implements GoogleOAuthStateRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(state: NewGoogleOAuthState): Promise<void> {
    await translateDatabaseErrors(() => this.prisma.googleOAuthState.create({ data: state }));
  }

  async consume(stateHash: string, now: Date): Promise<ConsumedGoogleOAuthState | null> {
    // Una sola sentencia: la condición de «sin usar y sin caducar» y la marca de uso se evalúan juntas,
    // así que con dos retornos simultáneos del mismo `state` solo uno obtiene la fila.
    const rows = await translateDatabaseErrors(
      () =>
        this.prisma.$queryRaw<{ school_id: string; user_id: string }[]>`
        UPDATE google_oauth_states
        SET used_at = ${now}
        WHERE state_hash = ${stateHash} AND used_at IS NULL AND expires_at > ${now}
        RETURNING school_id, user_id`,
    );
    const row = rows[0];
    return row === undefined ? null : { schoolId: row.school_id, userId: row.user_id };
  }
}
