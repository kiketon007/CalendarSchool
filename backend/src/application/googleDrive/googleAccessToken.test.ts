import { describe, expect, it, vi } from 'vitest';
import {
  GoogleDriveConnectionInvalid,
  GoogleGrantInvalid,
  GoogleUnavailable,
} from '../../domain/googleDrive/googleErrors.js';
import { googleAccessTokenFor } from './googleAccessToken.js';
import type { GoogleDriveGateway } from './googleDriveGateway.js';
import { TokenCipherError } from './tokenCipher.js';

const NOW = new Date('2026-12-26T09:00:00.000Z');
const input = {
  schoolId: 'school-1',
  actorId: 'user-1',
  refreshTokenCiphertext: Buffer.from('enc:refresh-1'),
};

function setup(
  options: {
    accessToken?: () => Promise<string>;
    decrypt?: (ciphertext: Buffer) => string;
  } = {},
) {
  const accessToken = vi
    .fn<GoogleDriveGateway['accessToken']>()
    .mockImplementation(options.accessToken ?? (() => Promise.resolve('access-1')));
  const markInvalid = vi.fn().mockResolvedValue(undefined);
  const decrypt = vi.fn().mockImplementation(options.decrypt ?? (() => 'refresh-1'));
  const logger = { info: vi.fn(), warn: vi.fn() };
  const dependencies = {
    gateway: { accessToken },
    connectionRepository: { markInvalid },
    tokenCipher: { decrypt },
    clock: { now: () => NOW },
    logger,
  };
  return { dependencies, accessToken, markInvalid, decrypt, logger };
}

describe('googleAccessTokenFor', () => {
  it('decrypts the refresh token and renews it, passing the signal of the caller', async () => {
    const { dependencies, accessToken, decrypt, markInvalid } = setup();
    const signal = new AbortController().signal;

    await expect(googleAccessTokenFor(dependencies, { ...input, signal })).resolves.toBe(
      'access-1',
    );

    expect(decrypt).toHaveBeenCalledWith(input.refreshTokenCiphertext);
    expect(accessToken).toHaveBeenCalledWith('refresh-1', signal);
    expect(markInvalid).not.toHaveBeenCalled();
  });

  it('marks the connection invalid when the stored token cannot be decrypted, without calling Google', async () => {
    const { dependencies, accessToken, markInvalid, logger } = setup({
      decrypt: () => {
        throw new TokenCipherError();
      },
    });

    await expect(googleAccessTokenFor(dependencies, input)).rejects.toBeInstanceOf(
      GoogleDriveConnectionInvalid,
    );

    expect(accessToken).not.toHaveBeenCalled();
    expect(markInvalid).toHaveBeenCalledWith('school-1', NOW);
    expect(logger.warn).toHaveBeenCalledWith(
      {
        event: 'GOOGLE_DRIVE_CONNECTION_INVALIDATED',
        school_id: 'school-1',
        actor_id: 'user-1',
        reason: 'undecryptable_token',
      },
      expect.any(String),
    );
  });

  it('marks the connection invalid when Google rejects the grant', async () => {
    const { dependencies, markInvalid, logger } = setup({
      accessToken: () => Promise.reject(new GoogleGrantInvalid()),
    });

    await expect(googleAccessTokenFor(dependencies, input)).rejects.toBeInstanceOf(
      GoogleDriveConnectionInvalid,
    );

    expect(markInvalid).toHaveBeenCalledWith('school-1', NOW);
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'grant_revoked' }),
      expect.any(String),
    );
  });

  it('lets GoogleUnavailable through without marking anything: nothing is known about the grant', async () => {
    const { dependencies, markInvalid, logger } = setup({
      accessToken: () => Promise.reject(new GoogleUnavailable()),
    });

    await expect(googleAccessTokenFor(dependencies, input)).rejects.toBeInstanceOf(
      GoogleUnavailable,
    );

    expect(markInvalid).not.toHaveBeenCalled();
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('never logs the tokens', async () => {
    const { dependencies, logger } = setup({
      accessToken: () => Promise.reject(new GoogleGrantInvalid()),
    });

    await googleAccessTokenFor(dependencies, input).catch(() => undefined);

    expect(JSON.stringify(logger.warn.mock.calls)).not.toContain('refresh-1');
  });
});
