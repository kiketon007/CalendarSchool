import { describe, expect, it, vi } from 'vitest';
import { googleDriveService } from './googleDriveService';

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const errorBody = (code: string) => ({ success: false, error: { code, message: 'x' } });

const connected = {
  status: 'CONNECTED',
  accountEmail: 'colegio@example.com',
  folder: { id: 'folder-1', name: 'Comedor' },
  connectedAt: '2026-12-25T10:00:00.000Z',
};

describe('googleDriveService.get', () => {
  it('asks for GET /api/google-drive and returns the connection', async () => {
    const authorizedFetch = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, { success: true, data: { connection: connected } }));

    const outcome = await googleDriveService.get(authorizedFetch);

    expect(authorizedFetch).toHaveBeenCalledExactlyOnceWith('/api/google-drive');
    expect(outcome).toEqual({ status: 'loaded', connection: connected });
  });

  it.each([
    [
      'DISCONNECTED',
      { status: 'DISCONNECTED', accountEmail: null, folder: null, connectedAt: null },
    ],
    [
      'NOT_CONFIGURED',
      { status: 'NOT_CONFIGURED', accountEmail: null, folder: null, connectedAt: null },
    ],
    ['INVALID', { status: 'INVALID', accountEmail: null, folder: null, connectedAt: null }],
    ['CONNECTED without folder', { ...connected, folder: null }],
  ])('loads a %s connection', async (_name, connection) => {
    const authorizedFetch = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, { success: true, data: { connection } }));

    expect(await googleDriveService.get(authorizedFetch)).toEqual({
      status: 'loaded',
      connection,
    });
  });

  it.each([
    ['without the connection', { success: true, data: {} }],
    [
      'with an unknown status',
      { success: true, data: { connection: { ...connected, status: 'X' } } },
    ],
    [
      'with a folder without name',
      { success: true, data: { connection: { ...connected, folder: { id: 'f' } } } },
    ],
    [
      'with an email that is not text',
      { success: true, data: { connection: { ...connected, accountEmail: 3 } } },
    ],
    [
      'with a date that is not a date',
      { success: true, data: { connection: { ...connected, connectedAt: 'ayer' } } },
    ],
  ])('is unavailable on a 200 %s', async (_name, body) => {
    const authorizedFetch = vi.fn().mockResolvedValue(jsonResponse(200, body));

    expect(await googleDriveService.get(authorizedFetch)).toEqual({ status: 'unavailable' });
  });

  it('maps 401 to unauthenticated and 403 FORBIDDEN to forbidden', async () => {
    expect(
      await googleDriveService.get(
        vi.fn().mockResolvedValue(jsonResponse(401, errorBody('INVALID_SESSION'))),
      ),
    ).toEqual({ status: 'unauthenticated' });
    expect(
      await googleDriveService.get(
        vi.fn().mockResolvedValue(jsonResponse(403, errorBody('FORBIDDEN'))),
      ),
    ).toEqual({ status: 'forbidden' });
  });

  it('is unavailable on a 5xx, on something that is not JSON and on a network error', async () => {
    expect(
      await googleDriveService.get(
        vi.fn().mockResolvedValue(jsonResponse(503, errorBody('DATABASE_UNAVAILABLE'))),
      ),
    ).toEqual({ status: 'unavailable' });
    expect(
      await googleDriveService.get(
        vi.fn().mockResolvedValue(new Response('<html>', { status: 200 })),
      ),
    ).toEqual({ status: 'unavailable' });
    expect(
      await googleDriveService.get(vi.fn().mockRejectedValue(new TypeError('network'))),
    ).toEqual({
      status: 'unavailable',
    });
  });
});

describe('googleDriveService.authorize', () => {
  it('posts to /api/google-drive/authorization without a body and returns the URL', async () => {
    const authorizedFetch = vi.fn().mockResolvedValue(
      jsonResponse(200, {
        success: true,
        data: { authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth?state=s' },
      }),
    );

    const outcome = await googleDriveService.authorize(authorizedFetch);

    expect(authorizedFetch).toHaveBeenCalledExactlyOnceWith('/api/google-drive/authorization', {
      method: 'POST',
    });
    expect(outcome).toEqual({
      status: 'started',
      authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth?state=s',
    });
  });

  it('accepts a URL of the own origin, the one the fake gateway returns outside production', async () => {
    const own = `${window.location.origin}/api/google-drive/oauth/callback?state=s&code=fake-code`;
    const authorizedFetch = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, { success: true, data: { authorizationUrl: own } }));

    expect(await googleDriveService.authorize(authorizedFetch)).toEqual({
      status: 'started',
      authorizationUrl: own,
    });
  });

  it('maps 409 GOOGLE_DRIVE_NOT_CONFIGURED to notConfigured', async () => {
    const authorizedFetch = vi
      .fn()
      .mockResolvedValue(jsonResponse(409, errorBody('GOOGLE_DRIVE_NOT_CONFIGURED')));

    expect(await googleDriveService.authorize(authorizedFetch)).toEqual({
      status: 'notConfigured',
    });
  });

  it.each([
    ['a URL that is not text', { success: true, data: { authorizationUrl: 3 } }],
    ['no URL', { success: true, data: {} }],
    ['an empty URL', { success: true, data: { authorizationUrl: '' } }],
    [
      'a URL that is not https',
      { success: true, data: { authorizationUrl: 'javascript:alert(1)' } },
    ],
    [
      'an http URL of another origin',
      { success: true, data: { authorizationUrl: 'http://evil.example.com/auth' } },
    ],
  ])('is unavailable on a 200 with %s', async (_name, body) => {
    const authorizedFetch = vi.fn().mockResolvedValue(jsonResponse(200, body));

    expect(await googleDriveService.authorize(authorizedFetch)).toEqual({ status: 'unavailable' });
  });

  it('maps 401, 403 and failures like the query', async () => {
    expect(
      await googleDriveService.authorize(
        vi.fn().mockResolvedValue(jsonResponse(401, errorBody('INVALID_SESSION'))),
      ),
    ).toEqual({ status: 'unauthenticated' });
    expect(
      await googleDriveService.authorize(
        vi.fn().mockResolvedValue(jsonResponse(403, errorBody('FORBIDDEN'))),
      ),
    ).toEqual({ status: 'forbidden' });
    expect(await googleDriveService.authorize(vi.fn().mockRejectedValue(new Error('x')))).toEqual({
      status: 'unavailable',
    });
  });
});

describe('googleDriveService.disconnect', () => {
  it('sends DELETE /api/google-drive and answers disconnected on 204', async () => {
    const authorizedFetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));

    const outcome = await googleDriveService.disconnect(authorizedFetch);

    expect(authorizedFetch).toHaveBeenCalledExactlyOnceWith('/api/google-drive', {
      method: 'DELETE',
    });
    expect(outcome).toEqual({ status: 'disconnected' });
  });

  it('maps 401, 403 and failures', async () => {
    expect(
      await googleDriveService.disconnect(
        vi.fn().mockResolvedValue(jsonResponse(401, errorBody('INVALID_SESSION'))),
      ),
    ).toEqual({ status: 'unauthenticated' });
    expect(
      await googleDriveService.disconnect(
        vi.fn().mockResolvedValue(jsonResponse(403, errorBody('FORBIDDEN'))),
      ),
    ).toEqual({ status: 'forbidden' });
    expect(
      await googleDriveService.disconnect(
        vi.fn().mockResolvedValue(jsonResponse(503, errorBody('DATABASE_UNAVAILABLE'))),
      ),
    ).toEqual({ status: 'unavailable' });
    expect(await googleDriveService.disconnect(vi.fn().mockRejectedValue(new Error('x')))).toEqual({
      status: 'unavailable',
    });
  });

  it('is unavailable on a 200 where a 204 is expected', async () => {
    expect(
      await googleDriveService.disconnect(
        vi.fn().mockResolvedValue(jsonResponse(200, { success: true })),
      ),
    ).toEqual({ status: 'unavailable' });
  });
});
