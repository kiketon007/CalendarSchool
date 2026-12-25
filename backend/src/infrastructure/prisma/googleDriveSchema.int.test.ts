import { beforeEach, describe, expect, it } from 'vitest';
import { testPrisma } from '../../../test/support/testPrisma.js';

const SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000001';
const OTHER_SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000002';
const ADMIN_ID = '0192f5a0-0000-7000-8000-0000000000a1';

const hash = (letter: string) => letter.repeat(64);

let sequence = 0;
function id() {
  sequence += 1;
  return `0192f5a0-0000-7000-8000-${String(1000 + sequence).padStart(12, '0')}`;
}

function connection(overrides: Record<string, unknown> = {}) {
  return {
    schoolId: SCHOOL_ID,
    accountEmail: 'colegio@example.com',
    refreshTokenCiphertext: Buffer.from([1, 2, 3]),
    connectedById: ADMIN_ID,
    ...overrides,
  };
}

function oauthState(overrides: Record<string, unknown> = {}) {
  return {
    id: id(),
    stateHash: hash('a'),
    schoolId: SCHOOL_ID,
    userId: ADMIN_ID,
    expiresAt: new Date('2026-12-25T10:10:00Z'),
    ...overrides,
  };
}

describe('google_drive_connections and google_oauth_states schema', () => {
  beforeEach(async () => {
    sequence = 0;
    for (const [schoolId, name] of [
      [SCHOOL_ID, 'ceiplluisvives'],
      [OTHER_SCHOOL_ID, 'ceiplaconcepcio'],
    ] as const) {
      await testPrisma.school.create({
        data: { id: schoolId, name, normalizedName: name, municipalityCode: '46250' },
      });
    }
    await testPrisma.user.create({
      data: {
        id: ADMIN_ID,
        schoolId: SCHOOL_ID,
        email: 'admin@example.com',
        passwordHash: '$2b$12$'.padEnd(60, 'x'),
        firstName: 'Nombre',
        lastName: 'Apellido',
        role: 'ADMIN',
      },
    });
  });

  describe('google_drive_connections', () => {
    it('stores a connection without folder, spreadsheet or invalid mark, with its dates by default', async () => {
      const saved = await testPrisma.googleDriveConnection.create({ data: connection() });

      expect(saved).toMatchObject({
        schoolId: SCHOOL_ID,
        accountEmail: 'colegio@example.com',
        folderId: null,
        folderName: null,
        spreadsheetId: null,
        invalidAt: null,
      });
      expect(Buffer.from(saved.refreshTokenCiphertext)).toEqual(Buffer.from([1, 2, 3]));
      expect(saved.connectedAt).toBeInstanceOf(Date);
      expect(saved.updatedAt).toBeInstanceOf(Date);
    });

    it('rejects a second connection for the same school (primary key)', async () => {
      await testPrisma.googleDriveConnection.create({ data: connection() });

      await expect(
        testPrisma.googleDriveConnection.create({
          data: connection({ accountEmail: 'b@example.com' }),
        }),
      ).rejects.toThrow(/google_drive_connections_pkey|Unique constraint/);
    });

    it('allows one connection per school', async () => {
      await testPrisma.googleDriveConnection.create({ data: connection() });

      await expect(
        testPrisma.googleDriveConnection.create({
          data: connection({ schoolId: OTHER_SCHOOL_ID, connectedById: null }),
        }),
      ).resolves.toMatchObject({ schoolId: OTHER_SCHOOL_ID });
    });

    it('keeps the connection and empties connected_by_id when the user is deleted', async () => {
      await testPrisma.googleDriveConnection.create({ data: connection() });

      await testPrisma.user.delete({ where: { id: ADMIN_ID } });

      await expect(
        testPrisma.googleDriveConnection.findUniqueOrThrow({ where: { schoolId: SCHOOL_ID } }),
      ).resolves.toMatchObject({ connectedById: null });
    });

    it('deletes the connection when its school is deleted', async () => {
      await testPrisma.googleDriveConnection.create({
        data: connection({ schoolId: OTHER_SCHOOL_ID, connectedById: null }),
      });

      await testPrisma.school.delete({ where: { id: OTHER_SCHOOL_ID } });

      await expect(testPrisma.googleDriveConnection.count()).resolves.toBe(0);
    });
  });

  describe('google_oauth_states', () => {
    it('stores a state not used yet', async () => {
      const saved = await testPrisma.googleOAuthState.create({ data: oauthState() });

      expect(saved).toMatchObject({ stateHash: hash('a'), schoolId: SCHOOL_ID, usedAt: null });
      expect(saved.createdAt).toBeInstanceOf(Date);
    });

    it('rejects a repeated state hash', async () => {
      await testPrisma.googleOAuthState.create({ data: oauthState() });

      await expect(
        testPrisma.googleOAuthState.create({ data: oauthState({ id: id() }) }),
      ).rejects.toThrow(/google_oauth_states_state_hash_key|Unique constraint/);
    });

    it('deletes the states when their user is deleted', async () => {
      await testPrisma.googleOAuthState.create({ data: oauthState() });

      await testPrisma.user.delete({ where: { id: ADMIN_ID } });

      await expect(testPrisma.googleOAuthState.count()).resolves.toBe(0);
    });
  });
});
