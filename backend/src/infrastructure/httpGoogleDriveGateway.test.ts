import { describe, expect, it, vi } from 'vitest';
import { GoogleGrantInvalid, GoogleUnavailable } from '../domain/googleDrive/googleErrors.js';
import { HttpGoogleDriveGateway } from './httpGoogleDriveGateway.js';

const REDIRECT_URI = 'http://localhost:5173/api/google-drive/oauth/callback';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function gatewayWith(fetchImpl: typeof fetch): HttpGoogleDriveGateway {
  return new HttpGoogleDriveGateway({
    clientId: 'client-id',
    clientSecret: 'client-secret',
    redirectUri: REDIRECT_URI,
    fetch: fetchImpl,
  });
}

function lastCall(fetchMock: ReturnType<typeof vi.fn>) {
  const [url, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
  const body = init.body instanceof URLSearchParams ? init.body : new URLSearchParams();
  return { url, init, body };
}

describe('HttpGoogleDriveGateway', () => {
  describe('authorizationUrl', () => {
    it('asks for drive.file only, offline access, consent and the folder selector', () => {
      const url = new URL(gatewayWith(vi.fn()).authorizationUrl('the-state'));

      expect(url.origin + url.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
      expect(Object.fromEntries(url.searchParams)).toEqual({
        client_id: 'client-id',
        redirect_uri: REDIRECT_URI,
        response_type: 'code',
        scope: 'https://www.googleapis.com/auth/drive.file',
        access_type: 'offline',
        prompt: 'consent',
        trigger_onepick: 'true',
        allow_folder_selection: 'true',
        mimetypes: 'application/vnd.google-apps.folder',
        state: 'the-state',
      });
    });
  });

  describe('exchangeCode', () => {
    it('posts the code and returns the refresh token and the access token', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue(json({ refresh_token: 'refresh-1', access_token: 'a' }));

      await expect(gatewayWith(fetchMock).exchangeCode('code-1')).resolves.toEqual({
        refreshToken: 'refresh-1',
        accessToken: 'a',
      });

      const { url, init, body } = lastCall(fetchMock);
      expect(url).toBe('https://oauth2.googleapis.com/token');
      expect(init.method).toBe('POST');
      expect(Object.fromEntries(body)).toEqual({
        code: 'code-1',
        client_id: 'client-id',
        client_secret: 'client-secret',
        redirect_uri: REDIRECT_URI,
        grant_type: 'authorization_code',
      });
    });

    it('maps invalid_grant to GoogleGrantInvalid', async () => {
      const fetchMock = vi.fn().mockResolvedValue(json({ error: 'invalid_grant' }, 400));

      await expect(gatewayWith(fetchMock).exchangeCode('used')).rejects.toBeInstanceOf(
        GoogleGrantInvalid,
      );
    });

    it('is unavailable when Google gives no refresh token or no access token', async () => {
      for (const body of [{ access_token: 'a' }, { refresh_token: 'r' }]) {
        const fetchMock = vi.fn().mockResolvedValue(json(body));

        await expect(gatewayWith(fetchMock).exchangeCode('c')).rejects.toBeInstanceOf(
          GoogleUnavailable,
        );
      }
    });
  });

  describe('accessToken', () => {
    it('renews with the refresh token', async () => {
      const fetchMock = vi.fn().mockResolvedValue(json({ access_token: 'access-1' }));

      await expect(gatewayWith(fetchMock).accessToken('refresh-1')).resolves.toBe('access-1');

      expect(Object.fromEntries(lastCall(fetchMock).body)).toEqual({
        refresh_token: 'refresh-1',
        client_id: 'client-id',
        client_secret: 'client-secret',
        grant_type: 'refresh_token',
      });
    });

    it('maps invalid_grant to GoogleGrantInvalid', async () => {
      const fetchMock = vi.fn().mockResolvedValue(json({ error: 'invalid_grant' }, 400));

      await expect(gatewayWith(fetchMock).accessToken('revoked')).rejects.toBeInstanceOf(
        GoogleGrantInvalid,
      );
    });
  });

  describe('failures of Google', () => {
    it.each([
      ['a 5xx', () => Promise.resolve(json({ error: 'backend_error' }, 503))],
      [
        'a 4xx that is not invalid_grant',
        () => Promise.resolve(json({ error: 'invalid_client' }, 401)),
      ],
      ['a network error', () => Promise.reject(new TypeError('fetch failed'))],
      [
        'a timeout',
        () => Promise.reject(new DOMException('The operation timed out', 'TimeoutError')),
      ],
      [
        'a response that is not JSON',
        () => Promise.resolve(new Response('<html>', { status: 200 })),
      ],
    ])('is GoogleUnavailable on %s', async (_name, respond) => {
      const fetchMock = vi.fn().mockImplementation(respond);

      await expect(gatewayWith(fetchMock).accessToken('r')).rejects.toBeInstanceOf(
        GoogleUnavailable,
      );
    });

    it('limits every call with a timeout signal', async () => {
      const fetchMock = vi.fn().mockResolvedValue(json({ access_token: 'a' }));

      await gatewayWith(fetchMock).accessToken('r');

      expect(lastCall(fetchMock).init.signal).toBeInstanceOf(AbortSignal);
    });

    it('does not put tokens or codes in the error message', async () => {
      const fetchMock = vi.fn().mockResolvedValue(json({ error: 'backend_error' }, 500));

      const error = await gatewayWith(fetchMock)
        .exchangeCode('secret-code')
        .catch((e: unknown) => e);

      expect((error as Error).message).not.toContain('secret-code');
    });
  });

  describe('accountEmail', () => {
    it('reads the email of the account with the bearer token', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue(json({ user: { emailAddress: 'a@example.com' } }));

      await expect(gatewayWith(fetchMock).accountEmail('access-1')).resolves.toBe('a@example.com');

      const { url, init } = lastCall(fetchMock);
      expect(url).toBe('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)');
      expect(init.headers).toMatchObject({ Authorization: 'Bearer access-1' });
    });

    it('is unavailable without an email in the response', async () => {
      const fetchMock = vi.fn().mockResolvedValue(json({ user: {} }));

      await expect(gatewayWith(fetchMock).accountEmail('a')).rejects.toBeInstanceOf(
        GoogleUnavailable,
      );
    });
  });

  describe('folder', () => {
    it('returns a folder', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue(
          json({ id: 'f1', name: 'Comedor', mimeType: 'application/vnd.google-apps.folder' }),
        );

      await expect(gatewayWith(fetchMock).folder('access-1', 'f1')).resolves.toEqual({
        id: 'f1',
        name: 'Comedor',
        isFolder: true,
      });
      expect(lastCall(fetchMock).url).toBe(
        'https://www.googleapis.com/drive/v3/files/f1?fields=id%2Cname%2CmimeType&supportsAllDrives=true',
      );
    });

    it('returns an item that is not a folder', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue(json({ id: 'x', name: 'Hoja', mimeType: 'application/pdf' }));

      await expect(gatewayWith(fetchMock).folder('a', 'x')).resolves.toMatchObject({
        isFolder: false,
      });
    });

    it.each([404, 403])('returns null on %i', async (status) => {
      const fetchMock = vi.fn().mockResolvedValue(json({ error: {} }, status));

      await expect(gatewayWith(fetchMock).folder('a', 'gone')).resolves.toBeNull();
    });

    it('is unavailable on a 5xx', async () => {
      const fetchMock = vi.fn().mockResolvedValue(json({}, 500));

      await expect(gatewayWith(fetchMock).folder('a', 'f')).rejects.toBeInstanceOf(
        GoogleUnavailable,
      );
    });

    it('encodes the id in the path', async () => {
      const fetchMock = vi.fn().mockResolvedValue(json({}, 404));

      await gatewayWith(fetchMock).folder('a', '../x');

      expect(lastCall(fetchMock).url).toContain('/files/..%2Fx?');
    });
  });

  describe('revoke', () => {
    it('posts the token to the revoke endpoint', async () => {
      const fetchMock = vi.fn().mockResolvedValue(new Response('', { status: 200 }));

      await gatewayWith(fetchMock).revoke('refresh-1');

      const { url, body } = lastCall(fetchMock);
      expect(url).toBe('https://oauth2.googleapis.com/revoke');
      expect(Object.fromEntries(body)).toEqual({ token: 'refresh-1' });
    });

    it('treats an already revoked token as done', async () => {
      const fetchMock = vi.fn().mockResolvedValue(json({ error: 'invalid_token' }, 400));

      await expect(gatewayWith(fetchMock).revoke('old')).resolves.toBeUndefined();
    });

    it('is unavailable on a 5xx', async () => {
      const fetchMock = vi.fn().mockResolvedValue(new Response('', { status: 503 }));

      await expect(gatewayWith(fetchMock).revoke('r')).rejects.toBeInstanceOf(GoogleUnavailable);
    });
  });
});
