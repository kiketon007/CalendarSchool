import { describe, expect, it, vi } from 'vitest';
import type { components } from '../api/generated/schema';
import { usersService } from './usersService';

type SchoolUser = components['schemas']['SchoolUser'];

const USER_ID = '0192f5a0-0000-7000-8000-0000000000a1';
const CLASS_ID = '0192f5a0-0000-7000-8000-000000000c01';

const user: SchoolUser = {
  id: USER_ID,
  firstName: 'Marta',
  lastName: 'García',
  email: 'marta@example.com',
  role: 'MEMBER',
  status: 'ACTIVE',
  passwordResetPending: false,
  defaultClass: { id: CLASS_ID, name: 'A', courseName: '1º Primaria' },
  createdAt: '2026-10-07T09:30:00.000Z',
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function errorBody(code: string, details?: unknown) {
  return { success: false, error: { code, message: 'mensaje técnico', details } };
}

function clientReturning(response: Response | Error) {
  return vi.fn((_input: string, _init?: RequestInit) =>
    response instanceof Error ? Promise.reject(response) : Promise.resolve(response),
  );
}

describe('usersService.setDefaultClass', () => {
  it('sends PUT /api/users/{id}/default-class with the class id as JSON', async () => {
    const client = clientReturning(jsonResponse(200, { success: true, data: user }));

    await usersService.setDefaultClass(client, USER_ID, CLASS_ID);

    expect(client).toHaveBeenCalledOnce();
    const [path, init] = client.mock.calls[0] ?? [];
    expect(path).toBe(`/api/users/${USER_ID}/default-class`);
    expect(init?.method).toBe('PUT');
    expect(new Headers(init?.headers).get('Content-Type')).toBe('application/json');
    expect(JSON.parse(init?.body as string)).toEqual({ classId: CLASS_ID });
  });

  it('sends null to remove the class', async () => {
    const client = clientReturning(
      jsonResponse(200, { success: true, data: { ...user, defaultClass: null } }),
    );

    const outcome = await usersService.setDefaultClass(client, USER_ID, null);

    expect(JSON.parse(client.mock.calls[0]?.[1]?.body as string)).toEqual({ classId: null });
    expect(outcome).toEqual({ status: 'updated', user: { ...user, defaultClass: null } });
  });

  it('returns the updated user on 200', async () => {
    const client = clientReturning(jsonResponse(200, { success: true, data: user }));

    await expect(usersService.setDefaultClass(client, USER_ID, CLASS_ID)).resolves.toEqual({
      status: 'updated',
      user,
    });
  });

  it('interprets a 400 with NOT_FOUND in classId as classNotFound', async () => {
    const client = clientReturning(
      jsonResponse(400, errorBody('VALIDATION_ERROR', [{ field: 'classId', code: 'NOT_FOUND' }])),
    );

    await expect(usersService.setDefaultClass(client, USER_ID, CLASS_ID)).resolves.toEqual({
      status: 'classNotFound',
    });
  });

  it.each([
    [404, errorBody('NOT_FOUND'), 'notFound'],
    [403, errorBody('FORBIDDEN'), 'forbidden'],
    [401, errorBody('INVALID_SESSION'), 'unauthenticated'],
    [503, errorBody('DATABASE_UNAVAILABLE'), 'unavailable'],
    [500, errorBody('INTERNAL_ERROR'), 'unavailable'],
    [
      400,
      errorBody('VALIDATION_ERROR', [{ field: 'classId', code: 'INVALID_FORMAT' }]),
      'unavailable',
    ],
  ])('interprets %i %j as %s', async (status, body, expected) => {
    const client = clientReturning(jsonResponse(status, body));

    await expect(usersService.setDefaultClass(client, USER_ID, CLASS_ID)).resolves.toEqual({
      status: expected,
    });
  });

  it('treats a 200 with an unexpected body as unavailable', async () => {
    const client = clientReturning(jsonResponse(200, { success: true, data: { id: USER_ID } }));

    await expect(usersService.setDefaultClass(client, USER_ID, CLASS_ID)).resolves.toEqual({
      status: 'unavailable',
    });
  });

  it('does not throw on a network failure', async () => {
    const client = clientReturning(new TypeError('Failed to fetch'));

    await expect(usersService.setDefaultClass(client, USER_ID, CLASS_ID)).resolves.toEqual({
      status: 'unavailable',
    });
  });
});
