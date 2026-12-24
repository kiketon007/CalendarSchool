import { describe, expect, it, vi } from 'vitest';
import type { components } from '../api/generated/schema';
import { diningAttendanceService } from './diningAttendanceService';

type DiningAttendance = components['schemas']['DiningAttendance'];

const CLASS_ID = '0192f5a0-0000-7000-8000-0000000000e1';
const DAY = '2026-11-10';

const attendance: DiningAttendance = {
  date: DAY,
  status: 'OPEN',
  class: { id: CLASS_ID, name: 'A' },
  course: { id: 'course-1', name: '1º Primaria' },
  listSaved: true,
  savedAt: '2026-11-10T09:12:00.000Z',
  students: [
    {
      id: 'student-1',
      firstName: 'Ana',
      lastName: 'García',
      mealType: { id: 'meal-type-1', name: 'Sin gluten', color: 'orange' },
      attended: true,
      added: false,
    },
  ],
  addableStudents: [{ id: 'student-2', firstName: 'Luis', lastName: 'Pérez', mealType: null }],
};

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const ok = (data: unknown) => jsonResponse(200, { success: true, data });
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

describe('diningAttendanceService.today', () => {
  it('asks for GET /api/dining/today and returns the day and its status', async () => {
    const client = clientReturning(ok({ today: { date: DAY, status: 'WEEKEND', attendees: 0 } }));

    await expect(diningAttendanceService.today(client)).resolves.toEqual({
      status: 'loaded',
      today: { date: DAY, status: 'WEEKEND', attendees: 0 },
    });
    expect(client.mock.calls[0]?.[0]).toBe('/api/dining/today');
  });

  it.each<[unknown, string]>([
    [{ today: { date: DAY, status: 'MAÑANA', attendees: 0 } }, 'an unknown status'],
    [{ today: { date: 'hoy', status: 'OPEN' } }, 'a date that is not a date'],
    [{}, 'no day'],
  ])('does not accept %j (%s)', async (data) => {
    await expect(diningAttendanceService.today(clientReturning(ok(data)))).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it.each([
    [401, errorBody('INVALID_SESSION'), { status: 'unauthenticated' }],
    [503, errorBody('DATABASE_UNAVAILABLE'), { status: 'unavailable' }],
  ])('maps %i', async (status, body, expected) => {
    await expect(
      diningAttendanceService.today(clientReturning(jsonResponse(status, body))),
    ).resolves.toEqual(expected);
  });

  it('never throws', async () => {
    await expect(
      diningAttendanceService.today(clientReturning(new Error('network'))),
    ).resolves.toEqual({ status: 'unavailable' });
  });
});

describe('diningAttendanceService.getPanel', () => {
  it('asks for the panel of the class and the day, encoding both', async () => {
    const client = clientReturning(ok({ attendance }));

    await expect(diningAttendanceService.getPanel(client, CLASS_ID, DAY)).resolves.toEqual({
      status: 'loaded',
      attendance,
    });
    expect(client.mock.calls[0]?.[0]).toBe(
      `/api/dining/attendance/classes/${CLASS_ID}/days/${DAY}`,
    );
    await diningAttendanceService.getPanel(client, 'a b', 'x/y');
    expect(client.mock.calls[1]?.[0]).toBe('/api/dining/attendance/classes/a%20b/days/x%2Fy');
  });

  it.each<[unknown, string]>([
    [{ attendance: { ...attendance, status: 'otro' } }, 'an unknown status'],
    [{ attendance: { ...attendance, students: [{ id: 'x' }] } }, 'an invalid student'],
    [{ attendance: { ...attendance, savedAt: 'ayer' } }, 'a saved date that is not a date'],
    [{ attendance: { ...attendance, class: null } }, 'no class'],
    [{}, 'no panel'],
  ])('does not accept %j (%s)', async (data) => {
    await expect(
      diningAttendanceService.getPanel(clientReturning(ok(data)), CLASS_ID, DAY),
    ).resolves.toEqual({ status: 'unavailable' });
  });

  it.each([
    [404, errorBody('NOT_FOUND'), { status: 'notFound' }],
    [403, errorBody('FORBIDDEN'), { status: 'forbidden' }],
    [401, errorBody('INVALID_SESSION'), { status: 'unauthenticated' }],
    [500, errorBody('INTERNAL_ERROR'), { status: 'unavailable' }],
  ])('maps %i', async (status, body, expected) => {
    await expect(
      diningAttendanceService.getPanel(clientReturning(jsonResponse(status, body)), CLASS_ID, DAY),
    ).resolves.toEqual(expected);
  });

  it('never throws', async () => {
    await expect(
      diningAttendanceService.getPanel(clientReturning(new Error('network')), CLASS_ID, DAY),
    ).resolves.toEqual({ status: 'unavailable' });
  });
});

describe('diningAttendanceService.save', () => {
  const call = (client: ReturnType<typeof clientReturning>) =>
    diningAttendanceService.save(client, CLASS_ID, DAY, {
      changes: [{ studentId: 'student-1', attended: true }],
      removals: ['student-2'],
    });

  it('sends PUT with only the changes and the removals and returns the saved panel', async () => {
    const client = clientReturning(ok({ attendance }));

    await expect(call(client)).resolves.toEqual({ status: 'saved', attendance });
    expect(client.mock.calls[0]?.[0]).toBe(
      `/api/dining/attendance/classes/${CLASS_ID}/days/${DAY}`,
    );
    expect(client.mock.calls[0]?.[1]?.method).toBe('PUT');
    expect(sentBody(client.mock.calls[0]?.[1])).toEqual({
      changes: [{ studentId: 'student-1', attended: true }],
      removals: ['student-2'],
    });
  });

  it('sends the meal type of a change when it comes and nothing else about it', async () => {
    const client = clientReturning(ok({ attendance }));

    await diningAttendanceService.save(client, CLASS_ID, DAY, {
      changes: [
        { studentId: 'student-1', attended: true, mealTypeId: 'meal-type-1' },
        { studentId: 'student-2', attended: false },
      ],
    });

    expect(sentBody(client.mock.calls[0]?.[1])).toEqual({
      changes: [
        { studentId: 'student-1', attended: true, mealTypeId: 'meal-type-1' },
        { studentId: 'student-2', attended: false },
      ],
      removals: [],
    });
  });

  it('sends empty lists for an empty save', async () => {
    const client = clientReturning(ok({ attendance }));

    await diningAttendanceService.save(client, CLASS_ID, DAY, {});

    expect(sentBody(client.mock.calls[0]?.[1])).toEqual({ changes: [], removals: [] });
  });

  it.each([
    [
      400,
      errorBody('VALIDATION_ERROR', [{ field: 'changes[0].studentId', code: 'NOT_FOUND' }]),
      {
        status: 'validationError',
        details: [{ field: 'changes[0].studentId', code: 'NOT_FOUND' }],
      },
    ],
    [409, errorBody('DINING_DAY_NOT_OPEN'), { status: 'notOpen' }],
    [404, errorBody('NOT_FOUND'), { status: 'notFound' }],
    [403, errorBody('FORBIDDEN'), { status: 'forbidden' }],
    [401, errorBody('INVALID_SESSION'), { status: 'unauthenticated' }],
    [500, errorBody('INTERNAL_ERROR'), { status: 'unavailable' }],
  ])('maps %i', async (status, body, expected) => {
    await expect(call(clientReturning(jsonResponse(status, body)))).resolves.toEqual(expected);
  });

  it('does not accept a 200 with a malformed panel', async () => {
    await expect(call(clientReturning(ok({ attendance: { date: DAY } })))).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it.each([
    [
      'a student without mealType',
      { students: [{ ...attendance.students[0], mealType: undefined }] },
    ],
    [
      'a student with a meal type outside the palette',
      {
        students: [
          {
            ...attendance.students[0],
            mealType: { id: 'm', name: 'Sin gluten', color: 'chartreuse' },
          },
        ],
      },
    ],
    [
      'an addable student without mealType',
      { addableStudents: [{ id: 'student-2', firstName: 'Luis', lastName: 'Pérez' }] },
    ],
    [
      'an addable student with a meal type without name',
      {
        addableStudents: [
          {
            id: 'student-2',
            firstName: 'Luis',
            lastName: 'Pérez',
            mealType: { id: 'm', color: 'blue' },
          },
        ],
      },
    ],
  ])('does not accept %s', async (_name, change) => {
    await expect(
      call(clientReturning(ok({ attendance: { ...attendance, ...change } }))),
    ).resolves.toEqual({ status: 'unavailable' });
  });

  it('does not require the scholarship any more', async () => {
    await expect(call(clientReturning(ok({ attendance })))).resolves.toMatchObject({
      status: 'saved',
    });
  });

  it('never throws', async () => {
    await expect(call(clientReturning(new Error('network')))).resolves.toEqual({
      status: 'unavailable',
    });
  });
});
