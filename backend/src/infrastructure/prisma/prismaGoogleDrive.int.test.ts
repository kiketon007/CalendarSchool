import { beforeEach, describe, expect, it } from 'vitest';
import { testPrisma } from '../../../test/support/testPrisma.js';
import { PrismaActiveAdminChecker } from './prismaActiveAdminChecker.js';
import { PrismaGoogleDriveConnectionRepository } from './prismaGoogleDriveConnectionRepository.js';
import { PrismaGoogleOAuthStateRepository } from './prismaGoogleOAuthStateRepository.js';

const SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000001';
const OTHER_SCHOOL_ID = '0192f5a0-0000-7000-8000-000000000002';
const ADMIN_ID = '0192f5a0-0000-7000-8000-0000000000a1';
const MEMBER_ID = '0192f5a0-0000-7000-8000-0000000000a2';
const SUSPENDED_ADMIN_ID = '0192f5a0-0000-7000-8000-0000000000a3';

const connections = new PrismaGoogleDriveConnectionRepository(testPrisma);
const states = new PrismaGoogleOAuthStateRepository(testPrisma);
const adminChecker = new PrismaActiveAdminChecker(testPrisma);

const NOW = new Date('2026-12-25T10:00:00.000Z');
let sequence = 0;
function id() {
  sequence += 1;
  return `0192f5a0-0000-7000-8000-${String(2000 + sequence).padStart(12, '0')}`;
}

function newState(overrides: Partial<Parameters<typeof states.create>[0]> = {}) {
  return {
    id: id(),
    stateHash: 'a'.repeat(64),
    schoolId: SCHOOL_ID,
    userId: ADMIN_ID,
    expiresAt: new Date(NOW.getTime() + 10 * 60 * 1000),
    ...overrides,
  };
}

function newConnection(overrides: Partial<Parameters<typeof connections.save>[0]> = {}) {
  return {
    schoolId: SCHOOL_ID,
    accountEmail: 'colegio@example.com',
    refreshTokenCiphertext: Buffer.from([1, 2, 3]),
    folder: { id: 'folder-1', name: 'Comedor' },
    connectedById: ADMIN_ID,
    ...overrides,
  };
}

describe('Google Drive repositories', () => {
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
    for (const [userId, email, role, status] of [
      [ADMIN_ID, 'admin@example.com', 'ADMIN', 'ACTIVE'],
      [MEMBER_ID, 'miembro@example.com', 'MEMBER', 'ACTIVE'],
      [SUSPENDED_ADMIN_ID, 'suspendido@example.com', 'ADMIN', 'SUSPENDED'],
    ] as const) {
      await testPrisma.user.create({
        data: {
          id: userId,
          schoolId: SCHOOL_ID,
          email,
          passwordHash: '$2b$12$'.padEnd(60, 'x'),
          firstName: 'Nombre',
          lastName: 'Apellido',
          role,
          status,
        },
      });
    }
  });

  describe('PrismaGoogleOAuthStateRepository', () => {
    it('consumes a valid state once and gives back who started it', async () => {
      await states.create(newState());

      await expect(states.consume('a'.repeat(64), NOW)).resolves.toEqual({
        schoolId: SCHOOL_ID,
        userId: ADMIN_ID,
      });
      await expect(states.consume('a'.repeat(64), NOW)).resolves.toBeNull();
    });

    it('does not consume an expired or an unknown state, and leaves the expired one unused', async () => {
      await states.create(newState({ expiresAt: new Date(NOW.getTime() - 1) }));

      await expect(states.consume('a'.repeat(64), NOW)).resolves.toBeNull();
      await expect(states.consume('b'.repeat(64), NOW)).resolves.toBeNull();
      await expect(testPrisma.googleOAuthState.findFirstOrThrow()).resolves.toMatchObject({
        usedAt: null,
      });
    });

    it('marks the state as used at the given instant', async () => {
      await states.create(newState());

      await states.consume('a'.repeat(64), NOW);

      await expect(testPrisma.googleOAuthState.findFirstOrThrow()).resolves.toMatchObject({
        usedAt: NOW,
      });
    });

    it('lets only one of two simultaneous returns win', async () => {
      for (let round = 0; round < 5; round += 1) {
        const stateHash = String(round).repeat(64);
        await states.create(newState({ stateHash }));

        const results = await Promise.all(
          Array.from({ length: 6 }, () => states.consume(stateHash, NOW)),
        );

        expect(results.filter((result) => result !== null)).toHaveLength(1);
      }
    });
  });

  describe('PrismaGoogleDriveConnectionRepository', () => {
    it('finds nothing without a connection', async () => {
      await expect(connections.find(SCHOOL_ID)).resolves.toBeNull();
    });

    it('saves and reads a connection with the ciphertext byte for byte', async () => {
      await connections.save(newConnection());

      const found = await connections.find(SCHOOL_ID);

      expect(found).toMatchObject({
        schoolId: SCHOOL_ID,
        accountEmail: 'colegio@example.com',
        folder: { id: 'folder-1', name: 'Comedor' },
        spreadsheetId: null,
        invalidAt: null,
      });
      expect(found?.refreshTokenCiphertext).toEqual(Buffer.from([1, 2, 3]));
      expect(found?.connectedAt).toBeInstanceOf(Date);
    });

    it('saves a connection without folder', async () => {
      await connections.save(newConnection({ folder: null }));

      await expect(connections.find(SCHOOL_ID)).resolves.toMatchObject({ folder: null });
    });

    it('replaces the connection of the school, clearing the invalid mark and the spreadsheet', async () => {
      await connections.save(newConnection());
      await connections.markInvalid(SCHOOL_ID, NOW);
      await testPrisma.googleDriveConnection.update({
        where: { schoolId: SCHOOL_ID },
        data: { spreadsheetId: 'sheet-1' },
      });

      await connections.save(
        newConnection({ accountEmail: 'otra@example.com', folder: null, connectedById: MEMBER_ID }),
      );

      await expect(connections.find(SCHOOL_ID)).resolves.toMatchObject({
        accountEmail: 'otra@example.com',
        folder: null,
        spreadsheetId: null,
        invalidAt: null,
      });
      await expect(testPrisma.googleDriveConnection.count()).resolves.toBe(1);
    });

    it('marks as invalid only once and only its own school', async () => {
      await connections.save(newConnection());
      await connections.save(newConnection({ schoolId: OTHER_SCHOOL_ID, connectedById: ADMIN_ID }));

      await connections.markInvalid(SCHOOL_ID, NOW);
      await connections.markInvalid(SCHOOL_ID, new Date(NOW.getTime() + 1000));

      await expect(connections.find(SCHOOL_ID)).resolves.toMatchObject({ invalidAt: NOW });
      await expect(connections.find(OTHER_SCHOOL_ID)).resolves.toMatchObject({ invalidAt: null });
    });

    it('does nothing when marking a school without connection', async () => {
      await expect(connections.markInvalid(SCHOOL_ID, NOW)).resolves.toBeUndefined();
    });

    it('deletes only the connection of its own school, and is idempotent', async () => {
      await connections.save(newConnection());
      await connections.save(newConnection({ schoolId: OTHER_SCHOOL_ID, connectedById: ADMIN_ID }));

      await connections.delete(SCHOOL_ID);
      await connections.delete(SCHOOL_ID);

      await expect(connections.find(SCHOOL_ID)).resolves.toBeNull();
      await expect(connections.find(OTHER_SCHOOL_ID)).resolves.not.toBeNull();
    });

    describe('replaceSpreadsheet', () => {
      const spreadsheetOf = async (schoolId: string) =>
        (await connections.find(schoolId))?.spreadsheetId;

      it('remembers the first spreadsheet when there is none', async () => {
        await connections.save(newConnection());

        await expect(connections.replaceSpreadsheet(SCHOOL_ID, null, 'sheet-1')).resolves.toBe(
          true,
        );

        await expect(spreadsheetOf(SCHOOL_ID)).resolves.toBe('sheet-1');
      });

      it('replaces the remembered spreadsheet only when it is still the expected one', async () => {
        await connections.save(newConnection());
        await connections.replaceSpreadsheet(SCHOOL_ID, null, 'sheet-1');

        await expect(connections.replaceSpreadsheet(SCHOOL_ID, 'sheet-1', 'sheet-2')).resolves.toBe(
          true,
        );
        await expect(connections.replaceSpreadsheet(SCHOOL_ID, 'sheet-1', 'sheet-3')).resolves.toBe(
          false,
        );
        await expect(connections.replaceSpreadsheet(SCHOOL_ID, null, 'sheet-4')).resolves.toBe(
          false,
        );

        await expect(spreadsheetOf(SCHOOL_ID)).resolves.toBe('sheet-2');
      });

      it('does nothing without a connection', async () => {
        await expect(connections.replaceSpreadsheet(SCHOOL_ID, null, 'sheet-1')).resolves.toBe(
          false,
        );
        await expect(testPrisma.googleDriveConnection.count()).resolves.toBe(0);
      });

      it('only touches the connection of its own school', async () => {
        await connections.save(newConnection());
        await connections.save(
          newConnection({ schoolId: OTHER_SCHOOL_ID, connectedById: ADMIN_ID }),
        );

        await connections.replaceSpreadsheet(SCHOOL_ID, null, 'sheet-1');

        await expect(spreadsheetOf(OTHER_SCHOOL_ID)).resolves.toBeNull();
      });

      it('forgets the spreadsheet when the account is connected again, so a late claim of the old one fails', async () => {
        await connections.save(newConnection());
        await connections.replaceSpreadsheet(SCHOOL_ID, null, 'sheet-1');

        await connections.save(newConnection({ folder: { id: 'folder-2', name: 'Otra' } }));

        await expect(spreadsheetOf(SCHOOL_ID)).resolves.toBeNull();
        await expect(connections.replaceSpreadsheet(SCHOOL_ID, 'sheet-1', 'sheet-2')).resolves.toBe(
          false,
        );
      });

      it('lets only one of several simultaneous claims from "no spreadsheet" win', async () => {
        for (let round = 0; round < 5; round += 1) {
          await connections.save(newConnection());

          const results = await Promise.all(
            ['a', 'b', 'c', 'd'].map((name) =>
              connections.replaceSpreadsheet(SCHOOL_ID, null, `sheet-${round}-${name}`),
            ),
          );

          expect(results.filter(Boolean)).toHaveLength(1);
          const winner = results.indexOf(true);
          await expect(spreadsheetOf(SCHOOL_ID)).resolves.toBe(
            `sheet-${round}-${['a', 'b', 'c', 'd'][winner]}`,
          );
        }
      });
    });
  });

  describe('PrismaActiveAdminChecker', () => {
    it('is true only for an active administrator of that school', async () => {
      await expect(adminChecker.isActiveAdmin(SCHOOL_ID, ADMIN_ID)).resolves.toBe(true);
      await expect(adminChecker.isActiveAdmin(SCHOOL_ID, MEMBER_ID)).resolves.toBe(false);
      await expect(adminChecker.isActiveAdmin(SCHOOL_ID, SUSPENDED_ADMIN_ID)).resolves.toBe(false);
      await expect(adminChecker.isActiveAdmin(OTHER_SCHOOL_ID, ADMIN_ID)).resolves.toBe(false);
    });
  });
});
