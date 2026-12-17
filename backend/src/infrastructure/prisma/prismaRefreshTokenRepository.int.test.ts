import { describe, expect, it } from 'vitest';
import { DatabaseUnavailable } from '../../application/databaseUnavailable.js';
import { testDatabaseUrl, testPrisma, testSchema } from '../../../test/support/testPrisma.js';
import { createPrismaClient } from './createPrismaClient.js';
import { PrismaRefreshTokenRepository } from './prismaRefreshTokenRepository.js';

const repository = new PrismaRefreshTokenRepository(testPrisma);

const SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000001';
const USER_ID = '0192f5a0-0000-7000-8000-0000000000a1';
const TOKEN_ID = '0192f5a0-0000-7000-8000-0000000000b1';
const TOKEN_HASH = 'a'.repeat(64);

async function insertUserWithToken(
  overrides: { revokedAt?: Date; status?: 'ACTIVE' | 'SUSPENDED' } = {},
) {
  await testPrisma.school.create({
    data: {
      id: SCHOOL_ID,
      name: 'CEIP Lluís Vives',
      normalizedName: 'ceiplluisvives',
      municipalityCode: '46250',
    },
  });
  await testPrisma.user.create({
    data: {
      id: USER_ID,
      schoolId: SCHOOL_ID,
      email: 'jose@example.com',
      passwordHash: '$2b$12$'.padEnd(60, 'x'),
      firstName: 'José',
      lastName: 'García',
      role: 'ADMIN',
      status: overrides.status ?? 'ACTIVE',
    },
  });
  await testPrisma.refreshToken.create({
    data: {
      id: TOKEN_ID,
      userId: USER_ID,
      tokenHash: TOKEN_HASH,
      expiresAt: new Date('2026-10-10T08:00:00Z'),
      revokedAt: overrides.revokedAt ?? null,
    },
  });
}

describe('PrismaRefreshTokenRepository', () => {
  describe('findByHash', () => {
    it('returns the token with its user and school, without the password hash', async () => {
      await insertUserWithToken();

      const found = await repository.findByHash(TOKEN_HASH);

      expect(found).toEqual({
        token: {
          id: TOKEN_ID,
          userId: USER_ID,
          tokenHash: TOKEN_HASH,
          expiresAt: new Date('2026-10-10T08:00:00Z'),
          revokedAt: null,
        },
        user: {
          id: USER_ID,
          email: 'jose@example.com',
          firstName: 'José',
          lastName: 'García',
          role: 'ADMIN',
          status: 'ACTIVE',
          defaultClassId: null,
        },
        school: { id: SCHOOL_ID, name: 'CEIP Lluís Vives' },
      });
      expect(JSON.stringify(found)).not.toContain('$2b$12$');
    });

    it('returns the default class id of the user, and null once the class is deleted', async () => {
      await insertUserWithToken();
      const classId = '0192f5a0-0000-7000-8000-000000000c01';
      await testPrisma.course.create({
        data: {
          id: '0192f5a0-0000-7000-8000-000000000e01',
          schoolId: SCHOOL_ID,
          name: '1º Primaria',
          normalizedName: '1primaria',
          classes: { create: [{ id: classId, name: 'A', normalizedName: 'a' }] },
        },
      });
      await testPrisma.user.update({ where: { id: USER_ID }, data: { defaultClassId: classId } });

      expect((await repository.findByHash(TOKEN_HASH))?.user.defaultClassId).toBe(classId);

      await testPrisma.schoolClass.delete({ where: { id: classId } });

      expect((await repository.findByHash(TOKEN_HASH))?.user.defaultClassId).toBeNull();
    });

    it('returns revoked tokens and inactive users as they are, leaving the rule to the use case', async () => {
      const revokedAt = new Date('2026-10-09T09:00:00Z');
      await insertUserWithToken({ revokedAt, status: 'SUSPENDED' });

      const found = await repository.findByHash(TOKEN_HASH);

      expect(found?.token.revokedAt).toEqual(revokedAt);
      expect(found?.user.status).toBe('SUSPENDED');
    });

    it('returns null when no token has that hash', async () => {
      await insertUserWithToken();

      await expect(repository.findByHash('b'.repeat(64))).resolves.toBeNull();
    });
  });

  describe('findById', () => {
    it('returns the same data as findByHash, without the password hash', async () => {
      await insertUserWithToken();

      const byId = await repository.findById(TOKEN_ID);

      expect(byId).toEqual(await repository.findByHash(TOKEN_HASH));
      expect(byId).toMatchObject({
        token: { id: TOKEN_ID, userId: USER_ID },
        user: { id: USER_ID, role: 'ADMIN', status: 'ACTIVE' },
        school: { id: SCHOOL_ID },
      });
      expect(JSON.stringify(byId)).not.toContain('$2b$12$');
    });

    it('returns revoked sessions and inactive users as they are, leaving the rule to the use case', async () => {
      const revokedAt = new Date('2026-10-09T09:00:00Z');
      await insertUserWithToken({ revokedAt, status: 'SUSPENDED' });

      const found = await repository.findById(TOKEN_ID);

      expect(found?.token.revokedAt).toEqual(revokedAt);
      expect(found?.user.status).toBe('SUSPENDED');
    });

    it('returns null when no session has that id', async () => {
      await insertUserWithToken();

      await expect(repository.findById('0192f5a0-0000-7000-8000-0000000000b9')).resolves.toBeNull();
    });
  });

  describe('save', () => {
    const NEW_TOKEN_ID = '0192f5a0-0000-7000-8000-0000000000b2';
    const NEW_HASH = 'c'.repeat(64);
    const newToken = {
      id: NEW_TOKEN_ID,
      userId: USER_ID,
      tokenHash: NEW_HASH,
      expiresAt: new Date('2026-10-16T09:00:00Z'),
      revokedAt: null,
    };

    it('stores the token with its hash, expiry, user agent and IP', async () => {
      await insertUserWithToken();

      await repository.save(newToken);

      const stored = await testPrisma.refreshToken.findUniqueOrThrow({
        where: { id: NEW_TOKEN_ID },
      });
      expect(stored).toMatchObject(newToken);
    });

    it('can be read back by its hash, with its user and school', async () => {
      await insertUserWithToken();

      await repository.save(newToken);

      await expect(repository.findByHash(NEW_HASH)).resolves.toMatchObject({
        token: newToken,
        user: { id: USER_ID },
        school: { id: SCHOOL_ID },
      });
    });

    it('stores no data of the client: the row has only the fields of the session', async () => {
      await insertUserWithToken();

      await repository.save(newToken);

      const [row] = await testPrisma.$queryRawUnsafe<Record<string, unknown>[]>(
        `SELECT * FROM "${testSchema}".refresh_tokens WHERE id = $1::uuid`,
        NEW_TOKEN_ID,
      );
      expect(Object.keys(row ?? {}).sort()).toEqual([
        'created_at',
        'expires_at',
        'id',
        'revoked_at',
        'token_hash',
        'user_id',
      ]);
    });

    it('leaves the other sessions of the user untouched', async () => {
      await insertUserWithToken();

      await repository.save(newToken);

      expect(await testPrisma.refreshToken.count({ where: { userId: USER_ID } })).toBe(2);
      await expect(repository.findByHash(TOKEN_HASH)).resolves.not.toBeNull();
    });
  });

  describe('revoke', () => {
    const OTHER_TOKEN_ID = '0192f5a0-0000-7000-8000-0000000000b2';
    const REVOKED_AT = new Date('2026-10-09T10:00:00Z');

    async function insertOtherSession(): Promise<void> {
      await testPrisma.refreshToken.create({
        data: {
          id: OTHER_TOKEN_ID,
          userId: USER_ID,
          tokenHash: 'c'.repeat(64),
          expiresAt: new Date('2026-10-10T08:00:00Z'),
        },
      });
    }

    it('sets revokedAt on a usable session', async () => {
      await insertUserWithToken();

      await repository.revoke(TOKEN_ID, REVOKED_AT);

      const stored = await testPrisma.refreshToken.findUniqueOrThrow({ where: { id: TOKEN_ID } });
      expect(stored.revokedAt).toEqual(REVOKED_AT);
    });

    it('keeps the first instant when the session was already revoked', async () => {
      const firstRevocation = new Date('2026-10-09T09:00:00Z');
      await insertUserWithToken({ revokedAt: firstRevocation });

      await repository.revoke(TOKEN_ID, REVOKED_AT);

      const stored = await testPrisma.refreshToken.findUniqueOrThrow({ where: { id: TOKEN_ID } });
      expect(stored.revokedAt).toEqual(firstRevocation);
    });

    it('does not fail for a session that does not exist', async () => {
      await expect(repository.revoke(OTHER_TOKEN_ID, REVOKED_AT)).resolves.toBeUndefined();
    });

    it('leaves the other sessions of the user untouched', async () => {
      await insertUserWithToken();
      await insertOtherSession();

      await repository.revoke(TOKEN_ID, REVOKED_AT);

      const other = await testPrisma.refreshToken.findUniqueOrThrow({
        where: { id: OTHER_TOKEN_ID },
      });
      expect(other.revokedAt).toBeNull();
    });
  });
});

describe('PrismaRefreshTokenRepository with an unreachable database', () => {
  it('findByHash throws DatabaseUnavailable', async () => {
    const wrongCredentials = new URL(testDatabaseUrl);
    wrongCredentials.password = 'wrong-password';
    const prisma = createPrismaClient({ connectionString: wrongCredentials.toString() });

    await expect(
      new PrismaRefreshTokenRepository(prisma).findByHash(TOKEN_HASH),
    ).rejects.toBeInstanceOf(DatabaseUnavailable);

    await prisma.$disconnect();
  });

  it('findById throws DatabaseUnavailable', async () => {
    const wrongCredentials = new URL(testDatabaseUrl);
    wrongCredentials.password = 'wrong-password';
    const prisma = createPrismaClient({ connectionString: wrongCredentials.toString() });

    await expect(
      new PrismaRefreshTokenRepository(prisma).findById(TOKEN_ID),
    ).rejects.toBeInstanceOf(DatabaseUnavailable);

    await prisma.$disconnect();
  });

  it('save throws DatabaseUnavailable', async () => {
    const wrongCredentials = new URL(testDatabaseUrl);
    wrongCredentials.password = 'wrong-password';
    const prisma = createPrismaClient({ connectionString: wrongCredentials.toString() });

    await expect(
      new PrismaRefreshTokenRepository(prisma).save({
        id: '0192f5a0-0000-7000-8000-0000000000b2',
        userId: USER_ID,
        tokenHash: 'c'.repeat(64),
        expiresAt: new Date('2026-10-16T09:00:00Z'),
        revokedAt: null,
      }),
    ).rejects.toBeInstanceOf(DatabaseUnavailable);

    await prisma.$disconnect();
  });

  it('revoke throws DatabaseUnavailable', async () => {
    const wrongCredentials = new URL(testDatabaseUrl);
    wrongCredentials.password = 'wrong-password';
    const prisma = createPrismaClient({ connectionString: wrongCredentials.toString() });

    await expect(
      new PrismaRefreshTokenRepository(prisma).revoke(TOKEN_ID, new Date()),
    ).rejects.toBeInstanceOf(DatabaseUnavailable);

    await prisma.$disconnect();
  });
});
