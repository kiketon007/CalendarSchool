import { describe, expect, it, vi } from 'vitest';
import type { GoogleDriveConnectionRecord } from '../../domain/googleDrive/googleDriveConnectionRepository.js';
import { GoogleGrantInvalid, GoogleUnavailable } from '../../domain/googleDrive/googleErrors.js';
import { GetGoogleDriveConnection } from './getGoogleDriveConnection.js';
import type { GoogleDriveGateway } from './googleDriveGateway.js';
import { TokenCipherError } from './tokenCipher.js';

const NOW = new Date('2026-12-26T09:00:00.000Z');
const CONNECTED_AT = new Date('2026-12-25T10:00:00.000Z');

const record: GoogleDriveConnectionRecord = {
  schoolId: 'school-1',
  accountEmail: 'secreto@example.com',
  folder: { id: 'folder-1', name: 'Carpeta secreta' },
  spreadsheetId: null,
  invalidAt: null,
  connectedAt: CONNECTED_AT,
  refreshTokenCiphertext: Buffer.from('enc:refresh-1'),
};

interface Options {
  stored?: GoogleDriveConnectionRecord | null;
  configured?: boolean;
  accessToken?: () => Promise<string>;
  decrypt?: (ciphertext: Buffer) => string;
}

function setup(options: Options = {}) {
  const find = vi.fn().mockResolvedValue(options.stored === undefined ? record : options.stored);
  const markInvalid = vi.fn().mockResolvedValue(undefined);
  const accessToken = vi
    .fn<GoogleDriveGateway['accessToken']>()
    .mockImplementation(options.accessToken ?? (() => Promise.resolve('access-1')));
  const decrypt = vi.fn().mockImplementation(options.decrypt ?? (() => 'refresh-1'));
  const logger = { info: vi.fn(), warn: vi.fn() };
  const useCase = new GetGoogleDriveConnection({
    gateway: options.configured === false ? undefined : { accessToken },
    connectionRepository: { find, markInvalid },
    tokenCipher: { decrypt },
    clock: { now: () => NOW },
    logger,
  });
  return { find, markInvalid, accessToken, decrypt, logger, useCase };
}

const input = { schoolId: 'school-1', actorId: 'user-1' };

const empty = { accountEmail: null, folder: null, connectedAt: null };

describe('GetGoogleDriveConnection', () => {
  it('is NOT_CONFIGURED without a gateway and does not even read the database', async () => {
    const { find, useCase } = setup({ configured: false });

    await expect(useCase.execute(input)).resolves.toEqual({ status: 'NOT_CONFIGURED', ...empty });
    expect(find).not.toHaveBeenCalled();
  });

  it('is DISCONNECTED without a stored connection', async () => {
    const { useCase } = setup({ stored: null });

    await expect(useCase.execute(input)).resolves.toEqual({ status: 'DISCONNECTED', ...empty });
  });

  it('is CONNECTED with the account, the folder and the date once Google accepts the token', async () => {
    const { find, decrypt, accessToken, useCase } = setup();

    await expect(useCase.execute(input)).resolves.toEqual({
      status: 'CONNECTED',
      accountEmail: 'secreto@example.com',
      folder: { id: 'folder-1', name: 'Carpeta secreta' },
      connectedAt: CONNECTED_AT,
    });
    expect(find).toHaveBeenCalledExactlyOnceWith('school-1');
    expect(decrypt).toHaveBeenCalledExactlyOnceWith(record.refreshTokenCiphertext);
    expect(accessToken).toHaveBeenCalledExactlyOnceWith('refresh-1', undefined);
  });

  it('is CONNECTED with a null folder when none was chosen', async () => {
    const { useCase } = setup({ stored: { ...record, folder: null } });

    await expect(useCase.execute(input)).resolves.toMatchObject({
      status: 'CONNECTED',
      folder: null,
    });
  });

  it('is INVALID without asking Google when it is already marked', async () => {
    const { accessToken, markInvalid, useCase } = setup({
      stored: { ...record, invalidAt: new Date('2026-12-25T12:00:00.000Z') },
    });

    await expect(useCase.execute(input)).resolves.toEqual({ status: 'INVALID', ...empty });
    expect(accessToken).not.toHaveBeenCalled();
    expect(markInvalid).not.toHaveBeenCalled();
  });

  it('marks the connection as invalid and answers INVALID when Google says invalid_grant', async () => {
    const { markInvalid, logger, useCase } = setup({
      accessToken: () => Promise.reject(new GoogleGrantInvalid()),
    });

    await expect(useCase.execute(input)).resolves.toEqual({ status: 'INVALID', ...empty });

    expect(markInvalid).toHaveBeenCalledExactlyOnceWith('school-1', NOW);
    expect(logger.warn).toHaveBeenCalledExactlyOnceWith(
      {
        event: 'GOOGLE_DRIVE_CONNECTION_INVALIDATED',
        school_id: 'school-1',
        actor_id: 'user-1',
        reason: 'grant_revoked',
      },
      expect.any(String),
    );
  });

  it('marks the connection as invalid when the stored token cannot be decrypted', async () => {
    const { markInvalid, accessToken, logger, useCase } = setup({
      decrypt: () => {
        throw new TokenCipherError();
      },
    });

    await expect(useCase.execute(input)).resolves.toEqual({ status: 'INVALID', ...empty });

    expect(accessToken).not.toHaveBeenCalled();
    expect(markInvalid).toHaveBeenCalledExactlyOnceWith('school-1', NOW);
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'undecryptable_token' }),
      expect.any(String),
    );
  });

  it('answers what is stored, without marking anything, when Google does not respond', async () => {
    const { markInvalid, useCase } = setup({
      accessToken: () => Promise.reject(new GoogleUnavailable()),
    });

    await expect(useCase.execute(input)).resolves.toMatchObject({
      status: 'CONNECTED',
      accountEmail: 'secreto@example.com',
    });
    expect(markInvalid).not.toHaveBeenCalled();
  });

  it('never logs the email, the folder or tokens', async () => {
    const { logger, useCase } = setup({
      accessToken: () => Promise.reject(new GoogleGrantInvalid()),
    });
    await useCase.execute(input);

    const text = JSON.stringify([...logger.info.mock.calls, ...logger.warn.mock.calls]);
    for (const secret of ['secreto@example.com', 'Carpeta secreta', 'folder-1', 'refresh-1']) {
      expect(text).not.toContain(secret);
    }
  });
});
