import { describe, expect, it } from 'vitest';
import {
  diningClosedDaysLengths,
  diningFieldCases,
  diningPeriodCases,
} from '../../../test/support/diningFixtures.js';
import { parseClosedDaysRequest } from './closedDaysRequest.js';
import { parseCreateDiningCalendarRequest } from './createDiningCalendarRequest.js';
import { parsePriceRequest } from './priceRequest.js';
import { parseUpdateDiningCalendarRequest } from './updateDiningCalendarRequest.js';

const BASE = { name: '2026-2027', startDate: '2026-09-01', endDate: '2027-06-30', priceCents: 650 };

const label = (value: unknown) => (JSON.stringify(value) ?? 'undefined').slice(0, 40);

const names = diningFieldCases('name');
const dates = diningFieldCases('date');
const prices = diningFieldCases('priceCents');
const closedDay = diningFieldCases('closedDay');
const periods = diningPeriodCases();
const lengths = diningClosedDaysLengths();

describe('parseCreateDiningCalendarRequest', () => {
  it('accepts a valid body and cleans the name', () => {
    expect(parseCreateDiningCalendarRequest({ ...BASE, name: '  2026-2027  ' })).toEqual({
      success: true,
      data: BASE,
    });
  });

  it('ignores unknown properties such as the school', () => {
    const result = parseCreateDiningCalendarRequest({ ...BASE, schoolId: 'x' });
    expect(result).toEqual({ success: true, data: BASE });
  });

  describe('name (shared table)', () => {
    it.each(names.valid.map((value) => [label(value), value]))('accepts %s', (_l, value) => {
      expect(parseCreateDiningCalendarRequest({ ...BASE, name: value }).success).toBe(true);
    });
    it.each(names.invalid.map(({ value, code }) => [label(value), value, code]))(
      'rejects %s with %s',
      (_l, value, code) => {
        expect(parseCreateDiningCalendarRequest({ ...BASE, name: value })).toEqual({
          success: false,
          details: [{ field: 'name', code }],
        });
      },
    );
  });

  describe.each(['startDate', 'endDate'] as const)('%s (shared table)', (field) => {
    it.each(dates.valid.map((value) => [label(value), value]))('accepts %s', (_l, value) => {
      const body =
        field === 'startDate'
          ? { ...BASE, startDate: value, endDate: value }
          : { ...BASE, startDate: '2026-01-01', endDate: value };
      // Un periodo con las dos fechas iguales es válido; con inicio fijo, solo si cabe en 12 meses.
      const result = parseCreateDiningCalendarRequest(body);
      expect(result.success || result.details.every(({ field: f }) => f === 'endDate')).toBe(true);
    });
    it.each(dates.invalid.map(({ value, code }) => [label(value), value, code]))(
      'rejects %s with %s',
      (_l, value, code) => {
        expect(parseCreateDiningCalendarRequest({ ...BASE, [field]: value })).toEqual({
          success: false,
          details: [{ field, code }],
        });
      },
    );
  });

  describe('period (shared table)', () => {
    it.each(periods.valid.map((p) => [`${p.start} → ${p.end}`, p]))('accepts %s', (_l, p) => {
      expect(
        parseCreateDiningCalendarRequest({ ...BASE, startDate: p.start, endDate: p.end }).success,
      ).toBe(true);
    });
    it.each(periods.invalid.map((p) => [`${p.start} → ${p.end}`, p]))('rejects %s', (_l, p) => {
      expect(
        parseCreateDiningCalendarRequest({ ...BASE, startDate: p.start, endDate: p.end }),
      ).toEqual({ success: false, details: [{ field: 'endDate', code: p.code }] });
    });
    it('does not check the period when a date is invalid', () => {
      expect(
        parseCreateDiningCalendarRequest({ ...BASE, startDate: 'x', endDate: '2020-01-01' }),
      ).toEqual({ success: false, details: [{ field: 'startDate', code: 'INVALID_FORMAT' }] });
    });
  });

  describe('priceCents (shared table)', () => {
    it.each(prices.valid.map((value) => [label(value), value]))('accepts %s', (_l, value) => {
      expect(parseCreateDiningCalendarRequest({ ...BASE, priceCents: value }).success).toBe(true);
    });
    it.each(prices.invalid.map(({ value, code }) => [label(value), value, code]))(
      'rejects %s with %s',
      (_l, value, code) => {
        expect(parseCreateDiningCalendarRequest({ ...BASE, priceCents: value })).toEqual({
          success: false,
          details: [{ field: 'priceCents', code }],
        });
      },
    );
  });

  it('reports every invalid field in body order', () => {
    expect(parseCreateDiningCalendarRequest({})).toEqual({
      success: false,
      details: [
        { field: 'name', code: 'REQUIRED' },
        { field: 'startDate', code: 'REQUIRED' },
        { field: 'endDate', code: 'REQUIRED' },
        { field: 'priceCents', code: 'REQUIRED' },
      ],
    });
    expect(parseCreateDiningCalendarRequest(null).success).toBe(false);
  });
});

describe('parseUpdateDiningCalendarRequest', () => {
  it('accepts any single field and returns only those sent', () => {
    expect(parseUpdateDiningCalendarRequest({ name: ' 2027 ' })).toEqual({
      success: true,
      data: { name: '2027' },
    });
    expect(parseUpdateDiningCalendarRequest({ startDate: '2026-08-25' })).toEqual({
      success: true,
      data: { startDate: '2026-08-25' },
    });
    expect(parseUpdateDiningCalendarRequest({ endDate: '2027-07-15', x: 1 })).toEqual({
      success: true,
      data: { endDate: '2027-07-15' },
    });
  });

  it('requires at least one field', () => {
    for (const body of [{}, null, [], { other: 1 }]) {
      expect(parseUpdateDiningCalendarRequest(body)).toEqual({
        success: false,
        details: [{ field: 'name', code: 'REQUIRED' }],
      });
    }
  });

  it.each(names.invalid.map(({ value, code }) => [label(value), value, code]))(
    'rejects the name %s with %s',
    (_l, value, code) => {
      // Con `undefined` la clave existe y el campo cuenta como enviado.
      const result = parseUpdateDiningCalendarRequest({ name: value });
      expect(result).toEqual({ success: false, details: [{ field: 'name', code }] });
    },
  );

  it.each(dates.invalid.map(({ value, code }) => [label(value), value, code]))(
    'rejects the dates %s with %s',
    (_l, value, code) => {
      expect(
        parseUpdateDiningCalendarRequest({ startDate: value ?? null, endDate: value ?? null }),
      ).toEqual({
        success: false,
        details: [
          { field: 'startDate', code },
          { field: 'endDate', code },
        ],
      });
    },
  );
});

describe('parseClosedDaysRequest', () => {
  it('accepts a list as it comes, with repeated days and weekends', () => {
    expect(
      parseClosedDaysRequest({ closedDays: ['2026-12-24', '2026-12-24', '2026-12-26'] }),
    ).toEqual({ success: true, data: ['2026-12-24', '2026-12-24', '2026-12-26'] });
  });

  it.each(lengths.valid)('accepts a list of %i days', (length) => {
    const closedDays = Array.from({ length }, () => '2026-10-12');
    expect(parseClosedDaysRequest({ closedDays }).success).toBe(true);
  });

  it.each(lengths.invalid)('rejects a list of %i days', (length) => {
    const closedDays = Array.from({ length }, () => '2026-10-12');
    expect(parseClosedDaysRequest({ closedDays })).toEqual({
      success: false,
      details: [{ field: 'closedDays', code: 'INVALID_LENGTH' }],
    });
  });

  it.each([undefined, null, 'x', 5, {}])('requires a list, not %j', (closedDays) => {
    expect(parseClosedDaysRequest({ closedDays })).toEqual({
      success: false,
      details: [{ field: 'closedDays', code: 'REQUIRED' }],
    });
    expect(parseClosedDaysRequest(null).success).toBe(false);
  });

  it.each(closedDay.valid.map((value) => [label(value), value]))('accepts the day %s', (_l, v) => {
    expect(parseClosedDaysRequest({ closedDays: [v] }).success).toBe(true);
  });

  it.each(closedDay.invalid.map(({ value, code }) => [label(value), value, code]))(
    'rejects the day %s with %s at its position',
    (_l, value, code) => {
      expect(parseClosedDaysRequest({ closedDays: ['2026-10-12', value] })).toEqual({
        success: false,
        details: [{ field: 'closedDays[1]', code }],
      });
    },
  );
});

describe('parsePriceRequest', () => {
  it('accepts a valid price', () => {
    expect(parsePriceRequest({ priceCents: 700 })).toEqual({ success: true, data: 700 });
  });

  it.each(prices.invalid.map(({ value, code }) => [label(value), value, code]))(
    'rejects %s with %s',
    (_l, value, code) => {
      expect(parsePriceRequest({ priceCents: value })).toEqual({
        success: false,
        details: [{ field: 'priceCents', code }],
      });
    },
  );

  it('requires the price when the body is not an object', () => {
    expect(parsePriceRequest(null)).toEqual({
      success: false,
      details: [{ field: 'priceCents', code: 'REQUIRED' }],
    });
  });
});
