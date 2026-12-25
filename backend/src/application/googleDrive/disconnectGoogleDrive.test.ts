import { describe, expect, it, vi } from 'vitest';
import type { GoogleDriveConnectionRecord } from '../../domain/googleDrive/googleDriveConnectionRepository.js';
import { GoogleUnavailable } from '../../domain/googleDrive/googleErrors.js';
import { DisconnectGoogleDrive } from './disconnectGoogleDrive.js';
import { TokenCipherError } from './tokenCipher.js';

const record: GoogleDriveConnectionRecord = {
  schoolId: 'school-1',
  accountEmail: 'secreto@example.com',
  folder: null,
  spreadsheetId: null,
  invalidAt: null,
  connectedAt: new Date('2026-12-25T10:00:00.000Z'),
  refreshTokenCiphertext: Buffer.from('enc:refresh-1'),
};

interface Options {
  stored?: GoogleDriveConnectionRecord | null;
  configured?: boolean;
  revoke?: () => Promise<void>;
  decrypt?: () => string;
}

function setup(options: Options = {}) {
  const find = vi.fn().mockResolvedValue(options.stored === undefined ? record : options.stored);
  const deleteConnection = vi.fn().mockResolvedValue(undefined);
  const revoke = vi.fn().mockImplementation(options.revoke ?? (() => Promise.resolve()));
  const logger = { info: vi.fn(), warn: vi.fn() };
  const useCase = new DisconnectGoogleDrive({
    gateway: options.configured === false ? undefined : { revoke },
    connectionRepository: { find, delete: deleteConnection },
    tokenCipher: { decrypt: options.decrypt ?? (() => 'refresh-1') },
    logger,
  });
  return { find, deleteConnection, revoke, logger, useCase };
}

const input = { schoolId: 'school-1', actorId: 'user-1' };

describe('DisconnectGoogleDrive', () => {
  it('revokes the token in Google, deletes the connection of the school and logs it', async () => {
    const { revoke, deleteConnection, logger, useCase } = setup();

    await useCase.execute(input);

    expect(revoke).toHaveBeenCalledExactlyOnceWith('refresh-1');
    expect(deleteConnection).toHaveBeenCalledExactlyOnceWith('school-1');
    expect(logger.info).toHaveBeenCalledExactlyOnceWith(
      { event: 'GOOGLE_DRIVE_DISCONNECTED', school_id: 'school-1', actor_id: 'user-1' },
      expect.any(String),
    );
  });

  it('is idempotent: with no connection it does nothing and logs nothing', async () => {
    const { revoke, deleteConnection, logger, useCase } = setup({ stored: null });

    await expect(useCase.execute(input)).resolves.toBeUndefined();

    expect(revoke).not.toHaveBeenCalled();
    expect(deleteConnection).not.toHaveBeenCalled();
    expect(logger.info).not.toHaveBeenCalled();
  });

  it('deletes the connection even if Google does not respond to the revocation', async () => {
    const { deleteConnection, useCase } = setup({
      revoke: () => Promise.reject(new GoogleUnavailable()),
    });

    await useCase.execute(input);

    expect(deleteConnection).toHaveBeenCalledExactlyOnceWith('school-1');
  });

  it('deletes the connection even if the token cannot be decrypted, without revoking', async () => {
    const { revoke, deleteConnection, useCase } = setup({
      decrypt: () => {
        throw new TokenCipherError();
      },
    });

    await useCase.execute(input);

    expect(revoke).not.toHaveBeenCalled();
    expect(deleteConnection).toHaveBeenCalledExactlyOnceWith('school-1');
  });

  it('deletes the connection without a gateway, without revoking', async () => {
    const { revoke, deleteConnection, useCase } = setup({ configured: false });

    await useCase.execute(input);

    expect(revoke).not.toHaveBeenCalled();
    expect(deleteConnection).toHaveBeenCalledExactlyOnceWith('school-1');
  });

  it('never logs the email or tokens', async () => {
    const { logger, useCase } = setup();
    await useCase.execute(input);

    const text = JSON.stringify(logger.info.mock.calls);
    expect(text).not.toContain('secreto@example.com');
    expect(text).not.toContain('refresh-1');
  });
});
