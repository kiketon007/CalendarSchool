import { describe, expect, it, vi } from 'vitest';
import { GoogleDriveNotConfigured } from '../../domain/googleDrive/googleErrors.js';
import type { GoogleOAuthStateRepository } from '../../domain/googleDrive/googleOAuthStateRepository.js';
import type { GoogleDriveGateway } from './googleDriveGateway.js';
import { StartGoogleDriveAuthorization } from './startGoogleDriveAuthorization.js';

const NOW = new Date('2026-12-25T10:00:00.000Z');

function setup(options: { configured?: boolean } = {}) {
  const create = vi.fn<GoogleOAuthStateRepository['create']>().mockResolvedValue();
  const authorizationUrl = vi.fn(
    (state: string) => `https://accounts.google.com/auth?state=${state}`,
  );
  const gateway = { authorizationUrl } as unknown as GoogleDriveGateway;
  const useCase = new StartGoogleDriveAuthorization({
    gateway: options.configured === false ? undefined : gateway,
    stateRepository: { create },
    secretTokenGenerator: {
      generate: () => ({ token: 'the-state', hash: 'the-hash' }),
      hash: () => 'the-hash',
    },
    idGenerator: { generate: () => 'state-row-id' },
    clock: { now: () => NOW },
  });
  return { create, authorizationUrl, useCase };
}

describe('StartGoogleDriveAuthorization', () => {
  it('stores only the hash of the state, with the school, the user and 10 minutes, and returns the URL', async () => {
    const { create, authorizationUrl, useCase } = setup();

    const result = await useCase.execute({ schoolId: 'school-1', actorId: 'user-1' });

    expect(result).toEqual({
      authorizationUrl: 'https://accounts.google.com/auth?state=the-state',
    });
    expect(authorizationUrl).toHaveBeenCalledExactlyOnceWith('the-state');
    expect(create).toHaveBeenCalledExactlyOnceWith({
      id: 'state-row-id',
      stateHash: 'the-hash',
      schoolId: 'school-1',
      userId: 'user-1',
      expiresAt: new Date('2026-12-25T10:10:00.000Z'),
    });
  });

  it('fails without a gateway and stores nothing', async () => {
    const { create, useCase } = setup({ configured: false });

    await expect(
      useCase.execute({ schoolId: 'school-1', actorId: 'user-1' }),
    ).rejects.toBeInstanceOf(GoogleDriveNotConfigured);
    expect(create).not.toHaveBeenCalled();
  });
});
