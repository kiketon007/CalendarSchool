import { describe, expect, it } from 'vitest';
import { GoogleGrantInvalid, GoogleUnavailable } from '../domain/googleDrive/googleErrors.js';
import { FakeGoogleDriveGateway } from './fakeGoogleDriveGateway.js';

const gateway = new FakeGoogleDriveGateway('http://localhost:5173');

describe('FakeGoogleDriveGateway', () => {
  it('points the authorization URL straight to the own callback with a fake code and folder', () => {
    const url = new URL(gateway.authorizationUrl('the-state'));

    expect(url.origin + url.pathname).toBe('http://localhost:5173/api/google-drive/oauth/callback');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      state: 'the-state',
      code: 'fake-code',
      picked_file_ids: 'fake-folder',
    });
  });

  it('exchanges any normal code, and the same email and folder are always found', async () => {
    const { refreshToken } = await gateway.exchangeCode('fake-code');
    const accessToken = await gateway.accessToken(refreshToken);

    await expect(gateway.accountEmail(accessToken)).resolves.toBe('cuenta.falsa@example.com');
    await expect(gateway.folder(accessToken, 'fake-folder')).resolves.toEqual({
      id: 'fake-folder',
      name: 'Carpeta de prueba',
      isFolder: true,
    });
  });

  it('knows a file that is not a folder and nothing else', async () => {
    await expect(gateway.folder('a', 'fake-file')).resolves.toMatchObject({ isFolder: false });
    await expect(gateway.folder('a', 'unknown')).resolves.toBeNull();
  });

  it('fails the exchange with fake-invalid-grant and fake-unavailable', async () => {
    await expect(gateway.exchangeCode('fake-invalid-grant')).rejects.toBeInstanceOf(
      GoogleGrantInvalid,
    );
    await expect(gateway.exchangeCode('fake-unavailable')).rejects.toBeInstanceOf(
      GoogleUnavailable,
    );
  });

  it('connects with fake-revoked but then refuses to renew the token', async () => {
    const { refreshToken } = await gateway.exchangeCode('fake-revoked');

    await expect(gateway.accessToken(refreshToken)).rejects.toBeInstanceOf(GoogleGrantInvalid);
  });

  it('revokes without doing anything', async () => {
    await expect(gateway.revoke('any')).resolves.toBeUndefined();
  });
});
