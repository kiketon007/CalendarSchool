import { describe, expect, it, vi } from 'vitest';
import type { SheetCell } from '../domain/dining/diningDaySheet.js';
import {
  GoogleFileNotFound,
  GoogleGrantInvalid,
  GoogleUnavailable,
} from '../domain/googleDrive/googleErrors.js';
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

  describe('fileState', () => {
    it('asks only for the id and the trash flag, with the bearer token', async () => {
      const fetchMock = vi.fn().mockResolvedValue(json({ id: 'f 1', trashed: false }));

      await expect(gatewayWith(fetchMock).fileState('token-1', 'f 1')).resolves.toBe('AVAILABLE');

      const { url, init } = lastCall(fetchMock);
      expect(url).toBe(
        'https://www.googleapis.com/drive/v3/files/f%201?fields=id%2Ctrashed&supportsAllDrives=true',
      );
      expect(init.headers).toEqual({ Authorization: 'Bearer token-1' });
    });

    it('is MISSING when the file is in the trash', async () => {
      const fetchMock = vi.fn().mockResolvedValue(json({ id: 'f', trashed: true }));

      await expect(gatewayWith(fetchMock).fileState('t', 'f')).resolves.toBe('MISSING');
    });

    it.each([404, 403])('is MISSING on a %s', async (status) => {
      const fetchMock = vi.fn().mockResolvedValue(json({ error: { code: status } }, status));

      await expect(gatewayWith(fetchMock).fileState('t', 'f')).resolves.toBe('MISSING');
    });

    it('is unavailable when a 403 is a rate limit, so a busy Google never loses the sheet', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValue(json({ error: { errors: [{ reason: 'userRateLimitExceeded' }] } }, 403));

      await expect(gatewayWith(fetchMock).fileState('t', 'f')).rejects.toBeInstanceOf(
        GoogleUnavailable,
      );
    });

    it.each([500, 429])('is unavailable on a %s', async (status) => {
      const fetchMock = vi.fn().mockResolvedValue(json({}, status));

      await expect(gatewayWith(fetchMock).fileState('t', 'f')).rejects.toBeInstanceOf(
        GoogleUnavailable,
      );
    });

    it('is unavailable on a response without the expected fields', async () => {
      const fetchMock = vi.fn().mockResolvedValue(json({ unexpected: true }));

      await expect(gatewayWith(fetchMock).fileState('t', 'f')).rejects.toBeInstanceOf(
        GoogleUnavailable,
      );
    });
  });

  describe('createSpreadsheet', () => {
    it('creates a spreadsheet inside the folder and returns its id', async () => {
      const fetchMock = vi.fn().mockResolvedValue(json({ id: 'sheet-1' }));

      await expect(
        gatewayWith(fetchMock).createSpreadsheet('token-1', {
          title: 'Comedor · CEIP Les Arts',
          folderId: 'folder-1',
        }),
      ).resolves.toBe('sheet-1');

      const { url, init } = lastCall(fetchMock);
      expect(url).toBe(
        'https://www.googleapis.com/drive/v3/files?supportsAllDrives=true&fields=id',
      );
      expect(init.method).toBe('POST');
      expect(init.headers).toEqual({
        Authorization: 'Bearer token-1',
        'Content-Type': 'application/json',
      });
      expect(JSON.parse(init.body as string)).toEqual({
        name: 'Comedor · CEIP Les Arts',
        mimeType: 'application/vnd.google-apps.spreadsheet',
        parents: ['folder-1'],
      });
    });

    it('is GoogleFileNotFound when the folder does not exist', async () => {
      const fetchMock = vi.fn().mockResolvedValue(json({ error: { code: 404 } }, 404));

      await expect(
        gatewayWith(fetchMock).createSpreadsheet('t', { title: 'x', folderId: 'gone' }),
      ).rejects.toBeInstanceOf(GoogleFileNotFound);
    });

    it.each([
      ['a 403', () => Promise.resolve(json({}, 403))],
      ['a 5xx', () => Promise.resolve(json({}, 503))],
      ['a response without id', () => Promise.resolve(json({}))],
      ['a network error', () => Promise.reject(new TypeError('fetch failed'))],
    ])('is unavailable on %s', async (_name, respond) => {
      const fetchMock = vi.fn().mockImplementation(respond);

      await expect(
        gatewayWith(fetchMock).createSpreadsheet('t', { title: 'x', folderId: 'f' }),
      ).rejects.toBeInstanceOf(GoogleUnavailable);
    });
  });

  describe('writeFirstSheet', () => {
    const text = (value: string): SheetCell => ({ kind: 'text', value });
    const number = (value: number): SheetCell => ({ kind: 'number', value });
    const empty: SheetCell = { kind: 'empty' };

    const rows: SheetCell[][] = [
      [text('24/12/2026'), empty, empty],
      [empty, text('=SUMA(A1)'), number(0)],
    ];

    /** La respuesta de `spreadsheets.get` con pestañas dadas por (id, índice, filas, columnas). */
    function sheetsResponse(...tabs: [number, number, number, number][]): Response {
      return json({
        sheets: tabs.map(([sheetId, index, rowCount, columnCount]) => ({
          properties: { sheetId, index, gridProperties: { rowCount, columnCount } },
        })),
      });
    }

    it('reads the first tab by index and writes the whole tab in one batchUpdate', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(sheetsResponse([77, 1, 1000, 26], [55, 0, 1000, 26]))
        .mockResolvedValueOnce(json({}));

      await gatewayWith(fetchMock).writeFirstSheet('token-1', 'sheet 1', rows);

      expect(fetchMock).toHaveBeenCalledTimes(2);
      const [metaUrl, metaInit] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(metaUrl).toBe(
        'https://sheets.googleapis.com/v4/spreadsheets/sheet%201?fields=sheets.properties%28sheetId%2Cindex%2CgridProperties%29',
      );
      expect(metaInit.headers).toEqual({ Authorization: 'Bearer token-1' });

      const { url, init } = lastCall(fetchMock);
      expect(url).toBe('https://sheets.googleapis.com/v4/spreadsheets/sheet%201:batchUpdate');
      expect(init.method).toBe('POST');
      expect(JSON.parse(init.body as string)).toEqual({
        requests: [
          {
            updateCells: {
              range: {
                sheetId: 55,
                startRowIndex: 0,
                endRowIndex: 1000,
                startColumnIndex: 0,
                endColumnIndex: 26,
              },
              rows: [
                {
                  values: [{ userEnteredValue: { stringValue: '24/12/2026' } }, {}, {}],
                },
                {
                  values: [
                    {},
                    { userEnteredValue: { stringValue: '=SUMA(A1)' } },
                    { userEnteredValue: { numberValue: 0 } },
                  ],
                },
              ],
              fields: 'userEnteredValue',
            },
          },
        ],
      });
    });

    it('adds the missing columns before writing, so the range covers the new width', async () => {
      const wide = [Array.from({ length: 30 }, (_, i): SheetCell => number(i))];
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(sheetsResponse([5, 0, 1000, 26]))
        .mockResolvedValueOnce(json({}));

      await gatewayWith(fetchMock).writeFirstSheet('t', 's', wide);

      const body = JSON.parse(lastCall(fetchMock).init.body as string) as {
        requests: Record<string, unknown>[];
      };
      expect(body.requests).toHaveLength(2);
      expect(body.requests[0]).toEqual({
        appendDimension: { sheetId: 5, dimension: 'COLUMNS', length: 4 },
      });
      expect(body.requests[1]).toMatchObject({
        updateCells: { range: { endRowIndex: 1000, endColumnIndex: 30 } },
      });
    });

    it('adds the missing rows when the sheet has fewer than the table', async () => {
      const tall = Array.from({ length: 12 }, (): SheetCell[] => [number(1)]);
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(sheetsResponse([5, 0, 10, 26]))
        .mockResolvedValueOnce(json({}));

      await gatewayWith(fetchMock).writeFirstSheet('t', 's', tall);

      const body = JSON.parse(lastCall(fetchMock).init.body as string) as {
        requests: Record<string, unknown>[];
      };
      expect(body.requests[0]).toEqual({
        appendDimension: { sheetId: 5, dimension: 'ROWS', length: 2 },
      });
      expect(body.requests[1]).toMatchObject({
        updateCells: { range: { endRowIndex: 12, endColumnIndex: 26 } },
      });
    });

    it('is GoogleFileNotFound when the spreadsheet does not exist', async () => {
      const fetchMock = vi.fn().mockResolvedValue(json({ error: { code: 404 } }, 404));

      await expect(gatewayWith(fetchMock).writeFirstSheet('t', 's', rows)).rejects.toBeInstanceOf(
        GoogleFileNotFound,
      );
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('is GoogleFileNotFound when the batchUpdate finds the spreadsheet gone', async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(sheetsResponse([5, 0, 1000, 26]))
        .mockResolvedValueOnce(json({ error: { code: 404 } }, 404));

      await expect(gatewayWith(fetchMock).writeFirstSheet('t', 's', rows)).rejects.toBeInstanceOf(
        GoogleFileNotFound,
      );
    });

    it.each([
      ['a 403 when reading the tabs (Sheets API disabled)', [json({}, 403)]],
      ['a 5xx when reading the tabs', [json({}, 503)]],
      ['a spreadsheet without tabs', [json({ sheets: [] })]],
      ['a response of the tabs with another shape', [json({ sheets: [{}] })]],
      ['a 403 in the batchUpdate', [sheetsResponse([5, 0, 1000, 26]), json({}, 403)]],
      ['a 400 in the batchUpdate', [sheetsResponse([5, 0, 1000, 26]), json({}, 400)]],
      ['a 5xx in the batchUpdate', [sheetsResponse([5, 0, 1000, 26]), json({}, 500)]],
    ])('is unavailable on %s', async (_name, responses) => {
      const fetchMock = vi.fn();
      for (const response of responses) {
        fetchMock.mockResolvedValueOnce(response);
      }

      await expect(gatewayWith(fetchMock).writeFirstSheet('t', 's', rows)).rejects.toBeInstanceOf(
        GoogleUnavailable,
      );
    });
  });

  describe('deleteFile', () => {
    it('deletes the file', async () => {
      const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));

      await expect(gatewayWith(fetchMock).deleteFile('token-1', 'f 1')).resolves.toBeUndefined();

      const { url, init } = lastCall(fetchMock);
      expect(url).toBe('https://www.googleapis.com/drive/v3/files/f%201?supportsAllDrives=true');
      expect(init.method).toBe('DELETE');
      expect(init.headers).toEqual({ Authorization: 'Bearer token-1' });
    });

    it('treats a file that no longer exists as deleted', async () => {
      const fetchMock = vi.fn().mockResolvedValue(json({ error: { code: 404 } }, 404));

      await expect(gatewayWith(fetchMock).deleteFile('t', 'gone')).resolves.toBeUndefined();
    });

    it.each([403, 500])('is unavailable on a %s', async (status) => {
      const fetchMock = vi.fn().mockResolvedValue(json({}, status));

      await expect(gatewayWith(fetchMock).deleteFile('t', 'f')).rejects.toBeInstanceOf(
        GoogleUnavailable,
      );
    });
  });

  describe('the signal of the caller', () => {
    it('is combined with the own timeout instead of replacing it', async () => {
      const caller = new AbortController();
      const fetchMock = vi.fn().mockResolvedValue(json({ id: 'f', trashed: false }));

      await gatewayWith(fetchMock).fileState('t', 'f', caller.signal);

      expect(lastCall(fetchMock).init.signal).toBeInstanceOf(AbortSignal);
      expect(lastCall(fetchMock).init.signal).not.toBe(caller.signal);
    });

    it('aborts the call with GoogleUnavailable when the caller aborts', async () => {
      const caller = new AbortController();
      const fetchMock = vi.fn().mockImplementation(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () =>
              reject(new DOMException('aborted', 'AbortError')),
            );
          }),
      );

      const pending = gatewayWith(fetchMock).createSpreadsheet(
        't',
        { title: 'x', folderId: 'f' },
        caller.signal,
      );
      caller.abort();

      await expect(pending).rejects.toBeInstanceOf(GoogleUnavailable);
    });

    it('also limits the renewal of the access token', async () => {
      const caller = new AbortController();
      caller.abort();
      const fetchMock = vi
        .fn()
        .mockImplementation((_url: string, init: RequestInit) =>
          init.signal?.aborted
            ? Promise.reject(new DOMException('aborted', 'AbortError'))
            : Promise.resolve(json({ access_token: 'a' })),
        );

      await expect(gatewayWith(fetchMock).accessToken('r', caller.signal)).rejects.toBeInstanceOf(
        GoogleUnavailable,
      );
    });
  });
});
