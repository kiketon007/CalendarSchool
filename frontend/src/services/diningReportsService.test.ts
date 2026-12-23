import { describe, expect, it, vi } from 'vitest';
import { CLASS_A_ID, classListOf, classMonthOf, reportOf } from '../testSupport/dining';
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

  it('accepts the attendees of a day by meal type, with and without type', async () => {
    const day = {
      ...report.days[0],
      mealTypes: [
        { mealType: { id: 'm', name: 'Vegetariana', color: 'green' }, attendees: 2 },
        { mealType: null, attendees: 1 },
      ],
    };
    const client = clientReturning(ok({ report: { ...report, days: [day] } }));

    await expect(diningReportsService.get(client, ID)).resolves.toMatchObject({ status: 'loaded' });
  });

  it.each<[unknown, string]>([
    [
      { report: { ...report, days: [{ ...report.days[0], mealTypes: undefined }] } },
      'a day without the attendees by meal type',
    ],
    [
      { report: { ...report, days: [{ ...report.days[0], mealTypes: [{ attendees: 1 }] }] } },
      'a meal type row without its type',
    ],
    [
      {
        report: {
          ...report,
          days: [
            {
              ...report.days[0],
              mealTypes: [{ mealType: { id: 'm', name: 'x', color: 'rosa' }, attendees: 1 }],
            },
          ],
        },
      },
      'a meal type with a color out of the palette',
    ],
    [
      {
        report: {
          ...report,
          days: [{ ...report.days[0], mealTypes: [{ mealType: null, attendees: -1 }] }],
        },
      },
      'a negative number of attendees by meal type',
    ],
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

describe('diningReportsService.getClassList', () => {
  const classList = classListOf();
  const okList = (data: unknown = { classList }) => ok(data);

  it('asks for the students of a class on a day, encoding the identifiers', async () => {
    const client = clientReturning(okList());

    await expect(
      diningReportsService.getClassList(client, ID, CLASS_A_ID, '2026-11-09'),
    ).resolves.toEqual({ status: 'loaded', classList });
    expect(client.mock.calls[0]?.[0]).toBe(
      `/api/dining/calendars/${ID}/report/classes/${CLASS_A_ID}/days/2026-11-09/students`,
    );
    await diningReportsService.getClassList(client, 'a b', 'c/d', '2026-11-09');
    expect(client.mock.calls[1]?.[0]).toBe(
      '/api/dining/calendars/a%20b/report/classes/c%2Fd/days/2026-11-09/students',
    );
  });

  it('accepts a list without students', async () => {
    const empty = classListOf({ attendees: 0, students: [] });

    await expect(
      diningReportsService.getClassList(
        clientReturning(okList({ classList: empty })),
        ID,
        CLASS_A_ID,
        '2026-11-09',
      ),
    ).resolves.toEqual({ status: 'loaded', classList: empty });
  });

  it.each<[unknown, string]>([
    [{ classList: { ...classList, date: 'ayer' } }, 'a date that is not a date'],
    [{ classList: { ...classList, attendees: -1 } }, 'a negative count'],
    [{ classList: { ...classList, students: 'x' } }, 'students that are not a list'],
    [
      { classList: { ...classList, students: [{ ...classList.students[0], deleted: 'no' }] } },
      'a student with a mark that is not a boolean',
    ],
    [
      { classList: { ...classList, students: [{ ...classList.students[0], lastName: 4 }] } },
      'a student with a last name that is not text',
    ],
    [
      { classList: { ...classList, students: [{ ...classList.students[0], mealType: 'x' }] } },
      'a meal type that is not an object',
    ],
    [
      {
        classList: {
          ...classList,
          students: [
            {
              ...classList.students[0],
              mealType: { id: 'mt-1', name: 'Sin gluten', color: 'fucsia' },
            },
          ],
        },
      },
      'a meal type with a color outside the palette',
    ],
    [
      {
        classList: {
          ...classList,
          students: [{ ...classList.students[0], mealType: undefined }],
        },
      },
      'a student without the meal type field',
    ],
    [{}, 'no list'],
  ])('does not accept %j (%s)', async (data) => {
    await expect(
      diningReportsService.getClassList(
        clientReturning(okList(data)),
        ID,
        CLASS_A_ID,
        '2026-11-09',
      ),
    ).resolves.toEqual({ status: 'unavailable' });
  });

  it.each([
    [404, errorBody('NOT_FOUND'), { status: 'notFound' }],
    [403, errorBody('FORBIDDEN'), { status: 'forbidden' }],
    [401, errorBody('INVALID_SESSION'), { status: 'unauthenticated' }],
    [
      400,
      errorBody('VALIDATION_ERROR', [{ field: 'date', code: 'INVALID_FORMAT' }]),
      { status: 'unavailable' },
    ],
    [500, errorBody('INTERNAL_ERROR'), { status: 'unavailable' }],
  ])('maps %i', async (status, body, expected) => {
    await expect(
      diningReportsService.getClassList(
        clientReturning(jsonResponse(status, body)),
        ID,
        CLASS_A_ID,
        '2026-11-09',
      ),
    ).resolves.toEqual(expected);
  });

  it('never throws', async () => {
    await expect(
      diningReportsService.getClassList(
        clientReturning(new Error('network')),
        ID,
        CLASS_A_ID,
        '2026-11-09',
      ),
    ).resolves.toEqual({ status: 'unavailable' });
  });
});

describe('diningReportsService.getClassMonth', () => {
  const classMonth = classMonthOf();
  const okMonth = (data: unknown = { classMonth }) => ok(data);
  const call = (client: ReturnType<typeof clientReturning>) =>
    diningReportsService.getClassMonth(client, ID, CLASS_A_ID, '2026-11');

  it('asks for the attendance of a class in a month, encoding the identifiers', async () => {
    const client = clientReturning(okMonth());

    await expect(call(client)).resolves.toEqual({ status: 'loaded', classMonth });
    expect(client.mock.calls[0]?.[0]).toBe(
      `/api/dining/calendars/${ID}/report/classes/${CLASS_A_ID}/months/2026-11`,
    );
    await diningReportsService.getClassMonth(client, 'a b', 'c/d', '2026-11');
    expect(client.mock.calls[1]?.[0]).toBe(
      '/api/dining/calendars/a%20b/report/classes/c%2Fd/months/2026-11',
    );
  });

  it('accepts a month without students', async () => {
    const empty = classMonthOf({ attendees: 0, students: [] });

    await expect(call(clientReturning(okMonth({ classMonth: empty })))).resolves.toEqual({
      status: 'loaded',
      classMonth: empty,
    });
  });

  it.each<[unknown, string]>([
    [{ classMonth: { ...classMonth, from: 'ayer' } }, 'a date that is not a date'],
    [{ classMonth: { ...classMonth, attendees: -1 } }, 'a negative count'],
    [{ classMonth: { ...classMonth, days: 'x' } }, 'days that are not a list'],
    [
      {
        classMonth: {
          ...classMonth,
          days: [{ date: '2026-11-09', status: 'CLOSED', attendees: 0 }],
        },
      },
      'a status that does not exist',
    ],
    [
      {
        classMonth: {
          ...classMonth,
          days: [{ date: '2026-11-09', status: 'LISTED', attendees: -2 }],
        },
      },
      'a day with a negative count',
    ],
    [{ classMonth: { ...classMonth, students: 'x' } }, 'students that are not a list'],
    [
      {
        classMonth: {
          ...classMonth,
          students: [{ ...classMonth.students[0], attendedDates: undefined }],
        },
      },
      'a student without dates',
    ],
    [
      {
        classMonth: {
          ...classMonth,
          students: [{ ...classMonth.students[0], attendedDates: ['hoy'] }],
        },
      },
      'a student with a date that is not a date',
    ],
    [
      { classMonth: { ...classMonth, students: [{ ...classMonth.students[0], deleted: 'no' }] } },
      'a student with a mark that is not a boolean',
    ],
    [
      { classMonth: { ...classMonth, students: [{ ...classMonth.students[0], lastName: 4 }] } },
      'a student with a last name that is not text',
    ],
    [
      {
        classMonth: {
          ...classMonth,
          students: [
            {
              ...classMonth.students[0],
              mealType: { id: 'mt-1', name: 'Sin gluten', color: 'fucsia' },
            },
          ],
        },
      },
      'a meal type with a color outside the palette',
    ],
    [
      {
        classMonth: {
          ...classMonth,
          students: [{ ...classMonth.students[0], mealType: undefined }],
        },
      },
      'a student without meal type',
    ],
    [{}, 'no month'],
  ])('does not accept %j (%s)', async (data) => {
    await expect(call(clientReturning(okMonth(data)))).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it.each([
    [404, errorBody('NOT_FOUND'), { status: 'notFound' }],
    [403, errorBody('FORBIDDEN'), { status: 'forbidden' }],
    [401, errorBody('INVALID_SESSION'), { status: 'unauthenticated' }],
    [
      400,
      errorBody('VALIDATION_ERROR', [{ field: 'month', code: 'OUT_OF_RANGE' }]),
      { status: 'unavailable' },
    ],
    [500, errorBody('INTERNAL_ERROR'), { status: 'unavailable' }],
  ])('maps %i', async (status, body, expected) => {
    await expect(call(clientReturning(jsonResponse(status, body)))).resolves.toEqual(expected);
  });

  it('never throws', async () => {
    await expect(call(clientReturning(new Error('network')))).resolves.toEqual({
      status: 'unavailable',
    });
  });
});
