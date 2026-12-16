import { describe, expect, it, vi } from 'vitest';
import { reportOf } from '../testSupport/dining';
import { diningReportsService } from './diningReportsService';

const ID = '0192f5a0-0000-7000-8000-000000000d01';
const report = reportOf();

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const ok = (data: unknown = { report }) => jsonResponse(200, { success: true, data });
const errorBody = (code: string, details?: unknown) => ({
  success: false,
  error: { code, message: 'x', ...(details === undefined ? {} : { details }) },
});

function clientReturning(response: Response | Error) {
  return vi.fn<(input: string, init?: RequestInit) => Promise<Response>>(() =>
    response instanceof Error ? Promise.reject(response) : Promise.resolve(response),
  );
}

describe('diningReportsService.get', () => {
  it('asks for the whole period without a range, encoding the id', async () => {
    const client = clientReturning(ok());

    await expect(diningReportsService.get(client, ID)).resolves.toEqual({
      status: 'loaded',
      report,
    });
    expect(client.mock.calls[0]?.[0]).toBe(`/api/dining/calendars/${ID}/report`);
    await diningReportsService.get(client, 'a b');
    expect(client.mock.calls[1]?.[0]).toBe('/api/dining/calendars/a%20b/report');
  });

  it('asks for the range it is given', async () => {
    const client = clientReturning(ok());

    await diningReportsService.get(client, ID, { from: '2026-11-09', to: '2026-11-13' });

    expect(client.mock.calls[0]?.[0]).toBe(
      `/api/dining/calendars/${ID}/report?from=2026-11-09&to=2026-11-13`,
    );
  });

  it('accepts the breakdown of a day by class', async () => {
    const day = {
      ...report.days[0],
      classes: [
        {
          classId: 'c',
          className: 'A',
          courseName: '1º',
          listed: true,
          attendees: 3,
          costCents: 1950,
        },
      ],
    };
    const client = clientReturning(ok({ report: { ...report, days: [day] } }));

    await expect(diningReportsService.get(client, ID)).resolves.toMatchObject({ status: 'loaded' });
  });

  it.each<[unknown, string]>([
    [
      { report: { ...report, days: [{ ...report.days[0], status: 'OTRO' }] } },
      'an unknown day status',
    ],
    [{ report: { ...report, days: [{ ...report.days[0], costCents: -1 }] } }, 'a negative cost'],
    [
      { report: { ...report, totals: { ...report.totals, daysWithoutList: 'x' } } },
      'a total that is not a number',
    ],
    [{ report: { ...report, from: 'ayer' } }, 'a start that is not a date'],
    [{ report: { ...report, classes: [{ classId: 'c' }] } }, 'an invalid class'],
    [
      { report: { ...report, calendar: { ...report.calendar, archivedAt: 'no' } } },
      'an invalid archive date',
    ],
    [{}, 'no report'],
  ])('does not accept %j (%s)', async (data) => {
    await expect(diningReportsService.get(clientReturning(ok(data)), ID)).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it.each([
    [
      400,
      errorBody('VALIDATION_ERROR', [{ field: 'to', code: 'INVALID_RANGE' }]),
      { status: 'validationError', details: [{ field: 'to', code: 'INVALID_RANGE' }] },
    ],
    [404, errorBody('NOT_FOUND'), { status: 'notFound' }],
    [403, errorBody('FORBIDDEN'), { status: 'forbidden' }],
    [401, errorBody('INVALID_SESSION'), { status: 'unauthenticated' }],
    [500, errorBody('INTERNAL_ERROR'), { status: 'unavailable' }],
  ])('maps %i', async (status, body, expected) => {
    await expect(
      diningReportsService.get(clientReturning(jsonResponse(status, body)), ID),
    ).resolves.toEqual(expected);
  });

  it('never throws', async () => {
    await expect(
      diningReportsService.get(clientReturning(new Error('network')), ID),
    ).resolves.toEqual({ status: 'unavailable' });
  });
});
