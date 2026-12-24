import { describe, expect, it, vi } from 'vitest';
import type { components } from '../api/generated/schema';
import { mealTypesService } from './mealTypesService';

type MealType = components['schemas']['MealType'];

const mealType: MealType = {
  id: '0192f5a0-0000-7000-8000-0000000000f1',
  name: 'Sin gluten',
  color: 'blue',
  isDefault: false,
  createdAt: '2026-12-19T09:30:00.000Z',
};

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const errorBody = (code: string) => ({ success: false, error: { code, message: 'x' } });

describe('mealTypesService.list', () => {
  it('asks for GET /api/meal-types and returns the meal types', async () => {
    const authorizedFetch = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, { success: true, data: { mealTypes: [mealType] } }));

    const outcome = await mealTypesService.list(authorizedFetch);

    expect(authorizedFetch).toHaveBeenCalledExactlyOnceWith('/api/meal-types');
    expect(outcome).toEqual({ status: 'loaded', mealTypes: [mealType] });
  });

  it('loads an empty list', async () => {
    const authorizedFetch = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, { success: true, data: { mealTypes: [] } }));

    expect(await mealTypesService.list(authorizedFetch)).toEqual({
      status: 'loaded',
      mealTypes: [],
    });
  });

  it.each([
    ['without the list', { success: true, data: {} }],
    ['with a list that is not an array', { success: true, data: { mealTypes: 'x' } }],
    [
      'with a meal type without id',
      {
        success: true,
        data: { mealTypes: [{ name: 'Halal', color: 'blue', createdAt: mealType.createdAt }] },
      },
    ],
    [
      'with a meal type without color',
      {
        success: true,
        data: { mealTypes: [{ id: mealType.id, name: 'Halal', createdAt: mealType.createdAt }] },
      },
    ],
    [
      'with a meal type whose color is not in the palette',
      { success: true, data: { mealTypes: [{ ...mealType, color: 'magenta' }] } },
    ],
    [
      'with a meal type without isDefault',
      {
        success: true,
        data: {
          mealTypes: [
            { id: mealType.id, name: 'Halal', color: 'blue', createdAt: mealType.createdAt },
          ],
        },
      },
    ],
    [
      'with a meal type whose isDefault is not a boolean',
      { success: true, data: { mealTypes: [{ ...mealType, isDefault: 'yes' }] } },
    ],
    [
      'with a meal type with an invalid date',
      { success: true, data: { mealTypes: [{ ...mealType, createdAt: 'ayer' }] } },
    ],
    [
      'with a meal type whose name is not a text',
      { success: true, data: { mealTypes: [{ ...mealType, name: 5 }] } },
    ],
  ])('is unavailable when the 200 comes %s', async (_label, body) => {
    const authorizedFetch = vi.fn().mockResolvedValue(jsonResponse(200, body));

    expect(await mealTypesService.list(authorizedFetch)).toEqual({ status: 'unavailable' });
  });

  it.each([
    [401, errorBody('INVALID_SESSION'), { status: 'unauthenticated' }],
    [403, errorBody('FORBIDDEN'), { status: 'forbidden' }],
    [403, errorBody('OTHER'), { status: 'unavailable' }],
    [503, errorBody('DATABASE_UNAVAILABLE'), { status: 'unavailable' }],
    [500, errorBody('INTERNAL_ERROR'), { status: 'unavailable' }],
  ])('interprets %i (%j)', async (status, body, expected) => {
    const authorizedFetch = vi.fn().mockResolvedValue(jsonResponse(status, body));

    expect(await mealTypesService.list(authorizedFetch)).toEqual(expected);
  });

  it('never rejects: a network failure is unavailable', async () => {
    const authorizedFetch = vi.fn().mockRejectedValue(new TypeError('network'));

    expect(await mealTypesService.list(authorizedFetch)).toEqual({ status: 'unavailable' });
  });

  it('is unavailable when the body is not JSON', async () => {
    const authorizedFetch = vi.fn().mockResolvedValue(new Response('<html>', { status: 200 }));

    expect(await mealTypesService.list(authorizedFetch)).toEqual({ status: 'unavailable' });
  });
});

describe('mealTypesService.create', () => {
  it('sends POST /api/meal-types with only the name and returns the created one', async () => {
    const authorizedFetch = vi
      .fn()
      .mockResolvedValue(jsonResponse(201, { success: true, data: { mealType } }));

    const outcome = await mealTypesService.create(authorizedFetch, 'Sin gluten');

    expect(authorizedFetch).toHaveBeenCalledExactlyOnceWith('/api/meal-types', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Sin gluten' }),
    });
    expect(outcome).toEqual({ status: 'created', mealType });
  });

  it('is unavailable when the 201 does not carry a valid meal type', async () => {
    const authorizedFetch = vi
      .fn()
      .mockResolvedValue(jsonResponse(201, { success: true, data: { mealType: { id: 1 } } }));

    expect(await mealTypesService.create(authorizedFetch, 'Halal')).toEqual({
      status: 'unavailable',
    });
  });

  it('returns the fields the server rejects', async () => {
    const details = [{ field: 'name', code: 'INVALID_LENGTH' }];
    const authorizedFetch = vi.fn().mockResolvedValue(
      jsonResponse(400, {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'x', details },
      }),
    );

    expect(await mealTypesService.create(authorizedFetch, 'a'.repeat(101))).toEqual({
      status: 'validationError',
      details,
    });
  });

  it('is unavailable when the 400 does not carry the fields as the contract says', async () => {
    const authorizedFetch = vi.fn().mockResolvedValue(
      jsonResponse(400, {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'x',
          details: [{ field: 'name', code: 'ZZZ' }],
        },
      }),
    );

    expect(await mealTypesService.create(authorizedFetch, 'Halal')).toEqual({
      status: 'unavailable',
    });
  });

  it.each([
    [401, errorBody('INVALID_SESSION'), { status: 'unauthenticated' }],
    [403, errorBody('FORBIDDEN'), { status: 'forbidden' }],
    [409, errorBody('MEAL_TYPE_ALREADY_EXISTS'), { status: 'alreadyExists' }],
    [409, errorBody('MEAL_TYPE_LIMIT_REACHED'), { status: 'limitReached' }],
    [409, errorBody('OTHER'), { status: 'unavailable' }],
    [503, errorBody('DATABASE_UNAVAILABLE'), { status: 'unavailable' }],
    [500, errorBody('INTERNAL_ERROR'), { status: 'unavailable' }],
  ])('interprets %i (%j)', async (status, body, expected) => {
    const authorizedFetch = vi.fn().mockResolvedValue(jsonResponse(status, body));

    expect(await mealTypesService.create(authorizedFetch, 'Halal')).toEqual(expected);
  });

  it('never rejects: a network failure is unavailable', async () => {
    const authorizedFetch = vi.fn().mockRejectedValue(new TypeError('network'));

    expect(await mealTypesService.create(authorizedFetch, 'Halal')).toEqual({
      status: 'unavailable',
    });
  });
});

describe('mealTypesService.changeColor', () => {
  const orange = { ...mealType, color: 'orange' };

  it('sends PATCH /api/meal-types/{id} with only the color and returns the changed type', async () => {
    const authorizedFetch = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, { success: true, data: { mealType: orange } }));

    const outcome = await mealTypesService.changeColor(authorizedFetch, mealType.id, 'orange');

    expect(authorizedFetch).toHaveBeenCalledExactlyOnceWith(`/api/meal-types/${mealType.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ color: 'orange' }),
    });
    expect(outcome).toEqual({ status: 'changed', mealType: orange });
  });

  it('is unavailable when the 200 does not carry a valid meal type', async () => {
    const authorizedFetch = vi
      .fn()
      .mockResolvedValue(jsonResponse(200, { success: true, data: { mealType: { id: 1 } } }));

    expect(await mealTypesService.changeColor(authorizedFetch, mealType.id, 'orange')).toEqual({
      status: 'unavailable',
    });
  });

  it('returns the fields the server rejects', async () => {
    const details = [{ field: 'color', code: 'INVALID_FORMAT' }];
    const authorizedFetch = vi.fn().mockResolvedValue(
      jsonResponse(400, {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'x', details },
      }),
    );

    expect(await mealTypesService.changeColor(authorizedFetch, mealType.id, 'orange')).toEqual({
      status: 'validationError',
      details,
    });
  });

  it.each([
    [401, errorBody('INVALID_SESSION'), { status: 'unauthenticated' }],
    [403, errorBody('FORBIDDEN'), { status: 'forbidden' }],
    [404, errorBody('NOT_FOUND'), { status: 'notFound' }],
    [409, errorBody('MEAL_TYPE_COLOR_IN_USE'), { status: 'colorInUse' }],
    [409, errorBody('OTHER'), { status: 'unavailable' }],
    [503, errorBody('DATABASE_UNAVAILABLE'), { status: 'unavailable' }],
    [500, errorBody('INTERNAL_ERROR'), { status: 'unavailable' }],
  ])('interprets %i (%j)', async (status, body, expected) => {
    const authorizedFetch = vi.fn().mockResolvedValue(jsonResponse(status, body));

    expect(await mealTypesService.changeColor(authorizedFetch, mealType.id, 'orange')).toEqual(
      expected,
    );
  });

  it('never rejects: a network failure is unavailable', async () => {
    const authorizedFetch = vi.fn().mockRejectedValue(new TypeError('network'));

    expect(await mealTypesService.changeColor(authorizedFetch, mealType.id, 'orange')).toEqual({
      status: 'unavailable',
    });
  });
});

describe('mealTypesService.setDefault', () => {
  const marked = { ...mealType, isDefault: true };

  it.each([true, false])(
    'sends PATCH /api/meal-types/{id} with only isDefault %s and returns the changed type',
    async (isDefault) => {
      const authorizedFetch = vi
        .fn()
        .mockResolvedValue(jsonResponse(200, { success: true, data: { mealType: marked } }));

      const outcome = await mealTypesService.setDefault(authorizedFetch, mealType.id, isDefault);

      expect(authorizedFetch).toHaveBeenCalledExactlyOnceWith(`/api/meal-types/${mealType.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isDefault }),
      });
      expect(outcome).toEqual({ status: 'changed', mealType: marked });
    },
  );

  it.each([
    [401, errorBody('INVALID_SESSION'), { status: 'unauthenticated' }],
    [403, errorBody('FORBIDDEN'), { status: 'forbidden' }],
    [404, errorBody('NOT_FOUND'), { status: 'notFound' }],
    [503, errorBody('DATABASE_UNAVAILABLE'), { status: 'unavailable' }],
  ])('interprets %i (%j)', async (status, body, expected) => {
    const authorizedFetch = vi.fn().mockResolvedValue(jsonResponse(status, body));

    expect(await mealTypesService.setDefault(authorizedFetch, mealType.id, true)).toEqual(expected);
  });

  it('never rejects: a network failure is unavailable', async () => {
    const authorizedFetch = vi.fn().mockRejectedValue(new TypeError('network'));

    expect(await mealTypesService.setDefault(authorizedFetch, mealType.id, true)).toEqual({
      status: 'unavailable',
    });
  });
});
