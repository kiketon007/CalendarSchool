import { describe, expect, it, vi } from 'vitest';
import { GoogleGrantInvalid, GoogleUnavailable } from '../../domain/googleDrive/googleErrors.js';
import { CompleteGoogleDriveAuthorization } from './completeGoogleDriveAuthorization.js';
import type { GoogleDriveGateway } from './googleDriveGateway.js';

const NOW = new Date('2026-12-25T10:00:00.000Z');
const SECRET_EMAIL = 'secreto@example.com';
const SECRET_FOLDER = 'Carpeta secreta';

interface Options {
  consumed?: { schoolId: string; userId: string } | null;
  isAdmin?: boolean;
  exchange?: () => Promise<{ refreshToken: string; accessToken: string }>;
  email?: () => Promise<string>;
  folder?: () => Promise<{ id: string; name: string; isFolder: boolean } | null>;
  configured?: boolean;
}

function setup(options: Options = {}) {
  const gateway = {
    exchangeCode: vi
      .fn<GoogleDriveGateway['exchangeCode']>()
      .mockImplementation(
        options.exchange ??
          (() => Promise.resolve({ refreshToken: 'refresh-1', accessToken: 'access-1' })),
      ),
    accountEmail: vi
      .fn<GoogleDriveGateway['accountEmail']>()
      .mockImplementation(options.email ?? (() => Promise.resolve(SECRET_EMAIL))),
    folder: vi
      .fn<GoogleDriveGateway['folder']>()
      .mockImplementation(
        options.folder ??
          (() => Promise.resolve({ id: 'folder-1', name: SECRET_FOLDER, isFolder: true })),
      ),
  };
  const consume = vi
    .fn()
    .mockResolvedValue(
      options.consumed === undefined
        ? { schoolId: 'school-1', userId: 'user-1' }
        : options.consumed,
    );
  const save = vi.fn().mockResolvedValue(undefined);
  const isActiveAdmin = vi.fn().mockResolvedValue(options.isAdmin ?? true);
  const logger = { info: vi.fn(), warn: vi.fn() };
  const useCase = new CompleteGoogleDriveAuthorization({
    gateway: options.configured === false ? undefined : gateway,
    stateRepository: { consume },
    connectionRepository: { save },
    adminChecker: { isActiveAdmin },
    secretTokenGenerator: { hash: (token) => `hash-of-${token}` },
    tokenCipher: { encrypt: (text) => Buffer.from(`enc:${text}`) },
    clock: { now: () => NOW },
    logger,
  });
  return { gateway, consume, save, isActiveAdmin, logger, useCase };
}

const callback = { state: 'the-state', code: 'the-code', pickedFileIds: 'folder-1' };

function loggedText(logger: ReturnType<typeof setup>['logger']): string {
  return JSON.stringify([...logger.info.mock.calls, ...logger.warn.mock.calls]);
}

describe('CompleteGoogleDriveAuthorization', () => {
  it('connects with the folder: stores the account and the encrypted token and answers connected', async () => {
    const { gateway, consume, save, logger, useCase } = setup();

    await expect(useCase.execute(callback)).resolves.toBe('connected');

    expect(consume).toHaveBeenCalledExactlyOnceWith('hash-of-the-state', NOW);
    expect(gateway.exchangeCode).toHaveBeenCalledExactlyOnceWith('the-code');
    expect(gateway.folder).toHaveBeenCalledExactlyOnceWith('access-1', 'folder-1');
    expect(save).toHaveBeenCalledExactlyOnceWith({
      schoolId: 'school-1',
      accountEmail: SECRET_EMAIL,
      refreshTokenCiphertext: Buffer.from('enc:refresh-1'),
      folder: { id: 'folder-1', name: SECRET_FOLDER },
      connectedById: 'user-1',
    });
    expect(logger.info).toHaveBeenCalledExactlyOnceWith(
      {
        event: 'GOOGLE_DRIVE_CONNECTED',
        school_id: 'school-1',
        actor_id: 'user-1',
        has_folder: true,
      },
      expect.any(String),
    );
  });

  it('uses the first of the picked files', async () => {
    const { gateway, useCase } = setup();

    await useCase.execute({ ...callback, pickedFileIds: 'folder-1, other' });

    expect(gateway.folder).toHaveBeenCalledExactlyOnceWith('access-1', 'folder-1');
  });

  it.each([
    ['nothing picked', undefined, () => Promise.resolve(null)],
    ['an empty list', '', () => Promise.resolve(null)],
    [
      'something that is not a folder',
      'file-1',
      () => Promise.resolve({ id: 'file-1', name: 'a.pdf', isFolder: false }),
    ],
    ['a folder that cannot be read', 'gone', () => Promise.resolve(null)],
  ])('connects without folder when it picks %s', async (_name, pickedFileIds, folder) => {
    const { save, logger, useCase } = setup({ folder });

    await expect(useCase.execute({ ...callback, pickedFileIds })).resolves.toBe('noFolder');

    expect(save).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ folder: null }));
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'GOOGLE_DRIVE_CONNECTED', has_folder: false }),
      expect.any(String),
    );
  });

  it.each([
    ['missing', undefined],
    ['empty', ''],
  ])('answers expired when the state is %s, without touching anything', async (_name, state) => {
    const { consume, gateway, save, logger, useCase } = setup();

    await expect(useCase.execute({ ...callback, state })).resolves.toBe('expired');

    expect(consume).not.toHaveBeenCalled();
    expect(gateway.exchangeCode).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'GOOGLE_DRIVE_CONNECTION_REJECTED',
        reason: 'expired_state',
      }),
      expect.any(String),
    );
  });

  it('answers expired when the state is used, expired or unknown', async () => {
    const { gateway, save, logger, useCase } = setup({ consumed: null });

    await expect(useCase.execute(callback)).resolves.toBe('expired');

    expect(gateway.exchangeCode).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'expired_state' }),
      expect.any(String),
    );
  });

  it('answers expired and stores nothing when the user is no longer an active administrator', async () => {
    const { isActiveAdmin, gateway, save, logger, useCase } = setup({ isAdmin: false });

    await expect(useCase.execute(callback)).resolves.toBe('expired');

    expect(isActiveAdmin).toHaveBeenCalledExactlyOnceWith('school-1', 'user-1');
    expect(gateway.exchangeCode).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'GOOGLE_DRIVE_CONNECTION_REJECTED',
        school_id: 'school-1',
        actor_id: 'user-1',
        reason: 'not_admin',
      }),
      expect.any(String),
    );
  });

  it('answers cancelled with error=access_denied, after consuming the state, and changes nothing', async () => {
    const { consume, gateway, save, logger, useCase } = setup();

    await expect(useCase.execute({ state: 'the-state', error: 'access_denied' })).resolves.toBe(
      'cancelled',
    );

    expect(consume).toHaveBeenCalledOnce();
    expect(gateway.exchangeCode).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(logger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'GOOGLE_DRIVE_CONNECTION_REJECTED',
        reason: 'cancelled',
      }),
      expect.any(String),
    );
  });

  it('answers failed with any other error of Google or without a code', async () => {
    const { gateway, useCase } = setup();

    await expect(useCase.execute({ state: 'the-state', error: 'server_error' })).resolves.toBe(
      'failed',
    );
    await expect(useCase.execute({ state: 'the-state' })).resolves.toBe('failed');

    expect(gateway.exchangeCode).not.toHaveBeenCalled();
  });

  it('answers failed when Google rejects the code, storing nothing', async () => {
    const { save, logger, useCase } = setup({
      exchange: () => Promise.reject(new GoogleGrantInvalid()),
    });

    await expect(useCase.execute(callback)).resolves.toBe('failed');

    expect(save).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'exchange_failed' }),
      expect.any(String),
    );
  });

  it.each([
    ['the exchange', { exchange: () => Promise.reject(new GoogleUnavailable()) }],
    ['the email', { email: () => Promise.reject(new GoogleUnavailable()) }],
    ['the folder', { folder: () => Promise.reject(new GoogleUnavailable()) }],
  ])(
    'answers failed and stores nothing when Google is unavailable at %s',
    async (_name, options) => {
      const { save, logger, useCase } = setup(options);

      await expect(useCase.execute(callback)).resolves.toBe('failed');

      expect(save).not.toHaveBeenCalled();
      expect(logger.warn).toHaveBeenCalledWith(
        expect.objectContaining({ reason: 'google_unavailable' }),
        expect.any(String),
      );
    },
  );

  it('answers failed without a gateway', async () => {
    const { save, useCase } = setup({ configured: false });

    await expect(useCase.execute(callback)).resolves.toBe('failed');

    expect(save).not.toHaveBeenCalled();
  });

  it('lets a database failure propagate', async () => {
    const { save, useCase } = setup();
    save.mockRejectedValue(new Error('boom'));

    await expect(useCase.execute(callback)).rejects.toThrow('boom');
  });

  it('never logs the email, the folder, the code, the state or tokens', async () => {
    const connected = setup();
    await connected.useCase.execute(callback);
    const rejected = setup({ exchange: () => Promise.reject(new GoogleGrantInvalid()) });
    await rejected.useCase.execute(callback);

    for (const text of [loggedText(connected.logger), loggedText(rejected.logger)]) {
      for (const secret of [
        SECRET_EMAIL,
        SECRET_FOLDER,
        'folder-1',
        'the-code',
        'the-state',
        'refresh-1',
        'access-1',
      ]) {
        expect(text).not.toContain(secret);
      }
    }
  });
});
