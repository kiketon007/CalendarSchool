import { describe, expect, it, vi } from 'vitest';
import type { components } from '../api/generated/schema';
import { diningCalendarsService } from './diningCalendarsService';

type DiningCalendar = components['schemas']['DiningCalendar'];

const ID = '0192f5a0-0000-7000-8000-000000000d01';

const calendar: DiningCalendar = {
  id: ID,
  name: '2026-2027',
  startDate: '2026-09-08',
  endDate: '2027-06-22',
  archivedAt: null,
  closedDays: ['2026-10-12'],
  daysWithoutList: [],
  prices: [{ effectiveFrom: '2026-09-08', priceCents: 650 }],
};

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const ok = (status = 200) => jsonResponse(status, { success: true, data: { calendar } });
const errorBody = (code: string, details?: unknown) => ({
  success: false,
  error: { code, message: 'x', ...(details === undefined ? {} : { details }) },
});

function clientReturning(response: Response | Error) {
  return vi.fn<(input: string, init?: RequestInit) => Promise<Response>>(() =>
    response instanceof Error ? Promise.reject(response) : Promise.resolve(response),
  );
}

const sentBody = (init: RequestInit | undefined): unknown =>
  typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;

/** Las operaciones que escriben sobre un calendario existente y la petición que deben hacer. */
const WRITES = [
  {
    name: 'update',
    call: (client: ReturnType<typeof clientReturning>) =>
      diningCalendarsService.update(client, ID, { name: 'x' }),
    method: 'PATCH',
    path: `/api/dining/calendars/${ID}`,
    body: { name: 'x' },
  },
  {
    name: 'replaceClosedDays',
    call: (client: ReturnType<typeof clientReturning>) =>
      diningCalendarsService.replaceClosedDays(client, ID, ['2026-10-12']),
    method: 'PUT',
    path: `/api/dining/calendars/${ID}/days`,
    body: { closedDays: ['2026-10-12'] },
  },
  {
    name: 'changePrice',
    call: (client: ReturnType<typeof clientReturning>) =>
      diningCalendarsService.changePrice(client, ID, 700),
    method: 'PUT',
    path: `/api/dining/calendars/${ID}/price`,
    body: { priceCents: 700 },
  },
  {
    name: 'archive',
    call: (client: ReturnType<typeof clientReturning>) =>
      diningCalendarsService.archive(client, ID),
    method: 'POST',
    path: `/api/dining/calendars/${ID}/archive`,
    body: undefined,
  },
] as const;

describe('diningCalendarsService.list', () => {
  it('asks for GET /api/dining/calendars and returns the summaries', async () => {
    const { closedDays: _c, prices: _p, daysWithoutList: _d, ...summary } = calendar;
    const client = clientReturning(
      jsonResponse(200, { success: true, data: { calendars: [summary] } }),
    );

    await expect(diningCalendarsService.list(client)).resolves.toEqual({
      status: 'loaded',
      calendars: [summary],
    });
    expect(client.mock.calls[0]?.[0]).toBe('/api/dining/calendars');
  });

  it.each([
    [{ success: true, data: { calendars: [{ id: 'x' }] } }, 'a summary without dates'],
    [{ success: true, data: {} }, 'no list'],
    [
      { success: true, data: { calendars: [{ ...calendar, archivedAt: 'not a date' }] } },
      'an invalid archive date',
    ],
  ])('is unavailable with %j (%s)', async (body, _reason) => {
    await expect(
      diningCalendarsService.list(clientReturning(jsonResponse(200, body))),
    ).resolves.toEqual({ status: 'unavailable' });
  });

  it.each([
    [401, errorBody('INVALID_SESSION'), 'unauthenticated'],
    [403, errorBody('FORBIDDEN'), 'forbidden'],
    [503, errorBody('DATABASE_UNAVAILABLE'), 'unavailable'],
    [403, errorBody('OTHER'), 'unavailable'],
  ])('maps %i %j to %s', async (status, body, expected) => {
    await expect(
      diningCalendarsService.list(clientReturning(jsonResponse(status, body))),
    ).resolves.toEqual({ status: expected });
  });

  it('never throws', async () => {
    await expect(
      diningCalendarsService.list(clientReturning(new Error('network'))),
    ).resolves.toEqual({ status: 'unavailable' });
  });
});

describe('diningCalendarsService.get', () => {
  it('encodes the id and returns the calendar', async () => {
    const client = clientReturning(ok());

    await expect(diningCalendarsService.get(client, 'a/b')).resolves.toEqual({
      status: 'loaded',
      calendar,
    });
    expect(client.mock.calls[0]?.[0]).toBe('/api/dining/calendars/a%2Fb');
  });

  it.each([
    [{ ...calendar, prices: [] }, 'no price tier'],
    [{ ...calendar, closedDays: ['12/10/2026'] }, 'a badly written day'],
    [
      { ...calendar, prices: [{ effectiveFrom: '2026-09-08', priceCents: 10_000 }] },
      'a price out of range',
    ],
    [
      { ...calendar, prices: [{ effectiveFrom: '2026-09-08', priceCents: 6.5 }] },
      'a fractional price',
    ],
  ])('is unavailable with %#: %s', async (bad, _reason) => {
    await expect(
      diningCalendarsService.get(
        clientReturning(jsonResponse(200, { success: true, data: { calendar: bad } })),
        ID,
      ),
    ).resolves.toEqual({ status: 'unavailable' });
  });

  it.each([
    [404, errorBody('NOT_FOUND'), 'notFound'],
    [401, errorBody('INVALID_SESSION'), 'unauthenticated'],
    [403, errorBody('FORBIDDEN'), 'forbidden'],
    [500, errorBody('INTERNAL_ERROR'), 'unavailable'],
  ])('maps %i to %s', async (status, body, expected) => {
    await expect(
      diningCalendarsService.get(clientReturning(jsonResponse(status, body)), ID),
    ).resolves.toEqual({ status: expected });
  });

  it('never throws', async () => {
    await expect(
      diningCalendarsService.get(clientReturning(new Error('network')), ID),
    ).resolves.toEqual({ status: 'unavailable' });
  });
});

describe('diningCalendarsService.create', () => {
  const input = {
    name: '2026-2027',
    startDate: '2026-09-08',
    endDate: '2027-06-22',
    priceCents: 650,
  };

  it('posts exactly the name, the dates and the price', async () => {
    const client = clientReturning(ok(201));

    const outcome = await diningCalendarsService.create(client, {
      ...input,
      schoolId: 'x',
    } as typeof input);

    expect(outcome).toEqual({ status: 'created', calendar });
    expect(client.mock.calls[0]?.[0]).toBe('/api/dining/calendars');
    expect(client.mock.calls[0]?.[1]?.method).toBe('POST');
    expect(sentBody(client.mock.calls[0]?.[1])).toEqual(input);
  });

  it.each([
    [
      400,
      errorBody('VALIDATION_ERROR', [{ field: 'name', code: 'REQUIRED' }]),
      { status: 'validationError', details: [{ field: 'name', code: 'REQUIRED' }] },
    ],
    [409, errorBody('DINING_CALENDAR_ALREADY_EXISTS'), { status: 'alreadyExists' }],
    [409, errorBody('DINING_CALENDAR_ALREADY_ACTIVE'), { status: 'alreadyActive' }],
    [403, errorBody('FORBIDDEN'), { status: 'forbidden' }],
    [401, errorBody('INVALID_SESSION'), { status: 'unauthenticated' }],
    [400, errorBody('VALIDATION_ERROR', 'mal'), { status: 'unavailable' }],
    [409, errorBody('DINING_CALENDAR_ARCHIVED'), { status: 'unavailable' }],
    [503, errorBody('DATABASE_UNAVAILABLE'), { status: 'unavailable' }],
  ])('maps %i %j', async (status, body, expected) => {
    await expect(
      diningCalendarsService.create(clientReturning(jsonResponse(status, body)), input),
    ).resolves.toEqual(expected);
  });

  it('is unavailable with a created calendar of another shape, and never throws', async () => {
    await expect(
      diningCalendarsService.create(
        clientReturning(jsonResponse(201, { success: true, data: { calendar: { id: 'x' } } })),
        input,
      ),
    ).resolves.toEqual({ status: 'unavailable' });
    await expect(
      diningCalendarsService.create(clientReturning(new Error('network')), input),
    ).resolves.toEqual({ status: 'unavailable' });
  });
});

describe.each(WRITES)('diningCalendarsService.$name', ({ call, method, path, body }) => {
  it('makes its request and returns the calendar as it was saved', async () => {
    const client = clientReturning(ok());

    await expect(call(client)).resolves.toEqual({ status: 'updated', calendar });
    expect(client.mock.calls[0]?.[0]).toBe(path);
    expect(client.mock.calls[0]?.[1]?.method).toBe(method);
    expect(sentBody(client.mock.calls[0]?.[1])).toEqual(body);
  });

  it.each([
    [
      400,
      errorBody('VALIDATION_ERROR', [{ field: 'priceCents', code: 'NOT_ALLOWED' }]),
      { status: 'validationError', details: [{ field: 'priceCents', code: 'NOT_ALLOWED' }] },
    ],
    [404, errorBody('NOT_FOUND'), { status: 'notFound' }],
    [409, errorBody('DINING_CALENDAR_ARCHIVED'), { status: 'archived' }],
    [409, errorBody('DINING_CALENDAR_DAYS_WITHOUT_LIST'), { status: 'daysWithoutList' }],
    [409, errorBody('DINING_CALENDAR_ALREADY_EXISTS'), { status: 'alreadyExists' }],
    [403, errorBody('FORBIDDEN'), { status: 'forbidden' }],
    [401, errorBody('INVALID_SESSION'), { status: 'unauthenticated' }],
    [500, errorBody('INTERNAL_ERROR'), { status: 'unavailable' }],
  ])('maps %i %j', async (status, response, expected) => {
    await expect(call(clientReturning(jsonResponse(status, response)))).resolves.toEqual(expected);
  });

  it('never throws', async () => {
    await expect(call(clientReturning(new Error('network')))).resolves.toEqual({
      status: 'unavailable',
    });
  });
});

describe('diningCalendarsService.archive', () => {
  it('sends no body without a confirmation and the confirmation when asked', async () => {
    const plain = clientReturning(ok());
    await diningCalendarsService.archive(plain, ID);
    expect(sentBody(plain.mock.calls[0]?.[1])).toBeUndefined();

    const confirmed = clientReturning(ok());
    await diningCalendarsService.archive(confirmed, ID, true);
    expect(sentBody(confirmed.mock.calls[0]?.[1])).toEqual({ confirmDaysWithoutList: true });
    expect(confirmed.mock.calls[0]?.[1]?.method).toBe('POST');
  });
});

describe('diningCalendarsService calendar shape', () => {
  it('does not accept a calendar without the days without a list', async () => {
    const { daysWithoutList: _d, ...old } = calendar;
    const client = clientReturning(jsonResponse(200, { success: true, data: { calendar: old } }));

    await expect(diningCalendarsService.get(client, ID)).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('does not accept a day without a list that is not a date', async () => {
    const client = clientReturning(
      jsonResponse(200, {
        success: true,
        data: { calendar: { ...calendar, daysWithoutList: ['mañana'] } },
      }),
    );

    await expect(diningCalendarsService.get(client, ID)).resolves.toEqual({
      status: 'unavailable',
    });
  });
});

describe('diningCalendarsService write ids', () => {
  it('encodes the id in every write', async () => {
    const client = clientReturning(ok());
    await diningCalendarsService.archive(client, 'a b');
    expect(client.mock.calls[0]?.[0]).toBe('/api/dining/calendars/a%20b/archive');
  });
});
