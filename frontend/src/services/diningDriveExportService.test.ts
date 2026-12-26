import { describe, expect, it, vi } from 'vitest';
import { diningDriveExportService } from './diningDriveExportService';

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const errorBody = (code: string) => ({ success: false, error: { code, message: 'x' } });

const exported = {
  date: '2026-12-24',
  spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/sheet-1/edit',
  rowCount: 12,
  createdSpreadsheet: true,
};

const CALENDAR_ID = '0192f5a0-0000-7000-8000-000000000d01';

describe('diningDriveExportService.exportDay', () => {
  it('posts to the export of the day without a body and returns the export', async () => {
    const authorizedFetch = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, { success: true, data: { export: exported } }));

    const outcome = await diningDriveExportService.exportDay(
      authorizedFetch,
      CALENDAR_ID,
      '2026-12-24',
    );

    expect(authorizedFetch).toHaveBeenCalledExactlyOnceWith(
      `/api/dining/calendars/${CALENDAR_ID}/report/days/2026-12-24/google-drive-export`,
      { method: 'POST' },
    );
    expect(outcome).toEqual({ status: 'exported', export: exported });
  });

  it('encodes the identifiers in the path', async () => {
    const authorizedFetch = vi.fn().mockResolvedValue(jsonResponse(503, {}));

    await diningDriveExportService.exportDay(authorizedFetch, 'a/b', '2026-12-24');

    expect(authorizedFetch.mock.calls[0]?.[0]).toBe(
      '/api/dining/calendars/a%2Fb/report/days/2026-12-24/google-drive-export',
    );
  });

  it.each([
    ['GOOGLE_DRIVE_NOT_CONNECTED', 'notConnected'],
    ['GOOGLE_DRIVE_NOT_CONFIGURED', 'notConfigured'],
    ['GOOGLE_DRIVE_CONNECTION_INVALID', 'connectionInvalid'],
    ['GOOGLE_DRIVE_FOLDER_UNAVAILABLE', 'folderUnavailable'],
  ])('reads a 409 %s as %s', async (code, status) => {
    const authorizedFetch = vi.fn().mockResolvedValue(jsonResponse(409, errorBody(code)));

    expect(
      await diningDriveExportService.exportDay(authorizedFetch, CALENDAR_ID, '2026-12-24'),
    ).toEqual({ status });
  });

  it('reads a 409 with another code as a failure', async () => {
    const authorizedFetch = vi.fn().mockResolvedValue(jsonResponse(409, errorBody('OTHER')));

    expect(
      await diningDriveExportService.exportDay(authorizedFetch, CALENDAR_ID, '2026-12-24'),
    ).toEqual({ status: 'failed' });
  });

  it('reads a 403 FORBIDDEN as forbidden and a 401 as unauthenticated', async () => {
    const forbidden = vi.fn().mockResolvedValue(jsonResponse(403, errorBody('FORBIDDEN')));
    const unauthenticated = vi
      .fn()
      .mockResolvedValue(jsonResponse(401, errorBody('INVALID_SESSION')));

    expect(await diningDriveExportService.exportDay(forbidden, CALENDAR_ID, '2026-12-24')).toEqual({
      status: 'forbidden',
    });
    expect(
      await diningDriveExportService.exportDay(unauthenticated, CALENDAR_ID, '2026-12-24'),
    ).toEqual({ status: 'unauthenticated' });
  });

  it.each([
    ['a 503 GOOGLE_DRIVE_UNAVAILABLE', jsonResponse(503, errorBody('GOOGLE_DRIVE_UNAVAILABLE'))],
    ['a 500', jsonResponse(500, errorBody('INTERNAL_ERROR'))],
    ['a 400', jsonResponse(400, errorBody('VALIDATION_ERROR'))],
    ['a 404', jsonResponse(404, errorBody('NOT_FOUND'))],
    ['a 403 that is not FORBIDDEN', jsonResponse(403, errorBody('ORIGIN_NOT_ALLOWED'))],
    ['a 200 without the export', jsonResponse(200, { success: true, data: {} })],
    ['a 200 that is not JSON', new Response('<html>', { status: 200 })],
    [
      'a 200 with a field of the wrong type',
      jsonResponse(200, { success: true, data: { export: { ...exported, rowCount: '12' } } }),
    ],
  ])('reads %s as a failure', async (_name, response) => {
    const authorizedFetch = vi.fn().mockResolvedValue(response);

    expect(
      await diningDriveExportService.exportDay(authorizedFetch, CALENDAR_ID, '2026-12-24'),
    ).toEqual({ status: 'failed' });
  });

  it.each([
    'http://docs.google.com/spreadsheets/d/sheet-1/edit',
    'https://evil.example.com/spreadsheets/d/sheet-1/edit',
    'https://docs.google.com.evil.example.com/spreadsheets/d/sheet-1/edit',
    'javascript:alert(1)',
    'https://docs.google.com/../evil',
  ])('does not trust the link %s', async (spreadsheetUrl) => {
    const authorizedFetch = vi
      .fn()
      .mockResolvedValue(
        jsonResponse(200, { success: true, data: { export: { ...exported, spreadsheetUrl } } }),
      );

    expect(
      await diningDriveExportService.exportDay(authorizedFetch, CALENDAR_ID, '2026-12-24'),
    ).toEqual({ status: 'failed' });
  });

  it('never rejects: a network error is a failure', async () => {
    const authorizedFetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));

    expect(
      await diningDriveExportService.exportDay(authorizedFetch, CALENDAR_ID, '2026-12-24'),
    ).toEqual({ status: 'failed' });
  });
});
