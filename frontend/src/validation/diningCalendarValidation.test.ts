import { describe, expect, it } from 'vitest';
import {
  diningClosedDaysLengths,
  diningFieldCases,
  diningPeriodCases,
} from '../testSupport/diningFixtures';
import {
  MAX_CLOSED_DAYS,
  diningErrorsFromServer,
  hasDiningDataChanges,
  validateClosedDay,
  validateClosedRange,
  validateDiningCalendar,
  validateDiningDate,
  validateDiningName,
  validateDiningPeriod,
  validatePriceCents,
  validatePriceText,
  workingDaysBetween,
} from './diningCalendarValidation';

const names = diningFieldCases('name');
const dates = diningFieldCases('date');
const prices = diningFieldCases('priceCents');
const closedDay = diningFieldCases('closedDay');
const periods = diningPeriodCases();
const lengths = diningClosedDaysLengths();

const label = (value: unknown) => (JSON.stringify(value) ?? 'undefined').slice(0, 40);

/** Solo los ejemplos de texto: el formulario nunca produce otro tipo de valor. */
const isTextCase = (value: unknown): value is string | undefined =>
  value === undefined || typeof value === 'string';

describe('validateDiningName (shared table of examples with the backend)', () => {
  it.each(names.valid.map((value) => [label(value), value]))('accepts %s', (_l, value) => {
    expect(validateDiningName((value as string | undefined) ?? '')).toBeUndefined();
  });

  it.each(
    names.invalid
      .filter(({ value }) => isTextCase(value))
      .map(({ value, code }) => [label(value), value, code]),
  )('rejects %s with %s', (_l, value, code) => {
    expect(validateDiningName((value as string | undefined) ?? '')).toBe(code);
  });
});

describe('validateDiningDate (shared table of examples with the backend)', () => {
  it.each(dates.valid.map((value) => [label(value), value]))('accepts %s', (_l, value) => {
    expect(validateDiningDate(value)).toBeUndefined();
  });
  it.each(dates.invalid.map(({ value, code }) => [label(value), value, code]))(
    'rejects %s with %s',
    (_l, value, code) => {
      expect(validateDiningDate(value)).toBe(code);
    },
  );
});

describe('validateClosedDay (shared table of examples with the backend)', () => {
  it.each(closedDay.valid.map((value) => [label(value), value]))('accepts %s', (_l, value) => {
    expect(validateClosedDay(value)).toBeUndefined();
  });
  it.each(closedDay.invalid.map(({ value, code }) => [label(value), value, code]))(
    'rejects %s with %s',
    (_l, value, code) => {
      expect(validateClosedDay(value)).toBe(code);
    },
  );
  it('has the same list limit as the server', () => {
    expect(Math.max(...lengths.valid)).toBe(MAX_CLOSED_DAYS);
    expect(lengths.invalid).toEqual([MAX_CLOSED_DAYS + 1]);
  });
});

describe('validatePriceCents (shared table of examples with the backend)', () => {
  it.each(prices.valid.map((value) => [label(value), value]))('accepts %s', (_l, value) => {
    expect(validatePriceCents(value)).toBeUndefined();
  });
  it.each(prices.invalid.map(({ value, code }) => [label(value), value, code]))(
    'rejects %s with %s',
    (_l, value, code) => {
      expect(validatePriceCents(value)).toBe(code);
    },
  );
});

describe('validateDiningPeriod (shared table of examples with the backend)', () => {
  it.each(periods.valid.map((p) => [`${p.start} → ${p.end}`, p]))('accepts %s', (_l, p) => {
    expect(validateDiningPeriod(p.start, p.end)).toBeUndefined();
  });
  it.each(periods.invalid.map((p) => [`${p.start} → ${p.end}`, p]))('rejects %s', (_l, p) => {
    expect(validateDiningPeriod(p.start, p.end)).toBe(p.code);
  });
});

describe('validatePriceText', () => {
  it.each(['6,5', '6.50', '0', '99,99'])('accepts %s', (text) => {
    expect(validatePriceText(text)).toBeUndefined();
  });
  it.each([
    ['', 'REQUIRED'],
    ['   ', 'REQUIRED'],
    ['abc', 'INVALID_FORMAT'],
    ['-1', 'INVALID_FORMAT'],
    ['6,555', 'INVALID_FORMAT'],
    ['100', 'OUT_OF_RANGE'],
    ['100,50', 'OUT_OF_RANGE'],
  ])('rejects %j with %s', (text, code) => {
    expect(validatePriceText(text)).toBe(code);
  });
});

describe('validateDiningCalendar', () => {
  const valid = { name: '2026-2027', startDate: '2026-09-01', endDate: '2027-06-30', price: '6,5' };

  it('accepts a valid form, with and without a price', () => {
    expect(validateDiningCalendar(valid)).toEqual({});
    expect(validateDiningCalendar({ ...valid, price: undefined })).toEqual({});
  });

  it('reports one error per field, with an empty date as required', () => {
    expect(validateDiningCalendar({ name: '', startDate: '', endDate: 'x', price: '' })).toEqual({
      name: 'REQUIRED',
      startDate: 'REQUIRED',
      endDate: 'INVALID_FORMAT',
      price: 'REQUIRED',
    });
  });

  it('puts the period error in the end date, only when both dates are valid', () => {
    expect(
      validateDiningCalendar({ ...valid, startDate: '2027-06-30', endDate: '2026-09-01' }).endDate,
    ).toBe('INVALID_RANGE');
    expect(validateDiningCalendar({ ...valid, endDate: '2027-09-01' }).endDate).toBe('TOO_LONG');
    expect(validateDiningCalendar({ ...valid, startDate: '' })).toEqual({ startDate: 'REQUIRED' });
  });
});

describe('diningErrorsFromServer', () => {
  it('maps the server fields to the form fields and keeps the first error of each', () => {
    expect(
      diningErrorsFromServer([
        { field: 'priceCents', code: 'NOT_ALLOWED' },
        { field: 'endDate', code: 'TOO_LONG' },
        { field: 'endDate', code: 'INVALID_RANGE' },
        { field: 'closedDays[0]', code: 'OUT_OF_RANGE' },
        { field: 'name', code: 'REQUIRED' },
      ]),
    ).toEqual({ price: 'NOT_ALLOWED', endDate: 'TOO_LONG', name: 'REQUIRED' });
  });
});

describe('hasDiningDataChanges', () => {
  const saved = { name: '2026-2027', startDate: '2026-09-01', endDate: '2027-06-30' };

  it('ignores spaces and detects real changes', () => {
    expect(hasDiningDataChanges(saved, { ...saved, name: '  2026-2027 ' })).toBe(false);
    expect(hasDiningDataChanges(saved, { ...saved, name: '2027' })).toBe(true);
    expect(hasDiningDataChanges(saved, { ...saved, startDate: '2026-08-25' })).toBe(true);
    expect(hasDiningDataChanges(saved, { ...saved, endDate: '2027-07-15' })).toBe(true);
  });
});

describe('validateClosedRange', () => {
  const period = { startDate: '2026-09-01', endDate: '2027-06-30' };

  it('accepts a range inside the period, also of one day', () => {
    expect(validateClosedRange('2026-12-21', '2027-01-06', period)).toBeUndefined();
    expect(validateClosedRange('2026-12-21', '2026-12-21', period)).toBeUndefined();
  });

  it.each([
    ['', '2026-12-21', { field: 'from', code: 'REQUIRED' }],
    ['2026-12-21', '', { field: 'to', code: 'REQUIRED' }],
    ['2026-08-31', '2026-12-21', { field: 'from', code: 'OUT_OF_RANGE' }],
    ['2026-12-21', '2027-07-01', { field: 'to', code: 'OUT_OF_RANGE' }],
    ['2027-01-06', '2026-12-21', { field: 'to', code: 'INVALID_RANGE' }],
  ])('rejects %j to %j', (from, to, expected) => {
    expect(validateClosedRange(from, to, period)).toEqual(expected);
  });
});

describe('workingDaysBetween', () => {
  it('skips weekends and includes both ends', () => {
    expect(workingDaysBetween('2026-12-18', '2026-12-22')).toEqual([
      '2026-12-18',
      '2026-12-21',
      '2026-12-22',
    ]);
  });
  it('is empty for a weekend only', () => {
    expect(workingDaysBetween('2026-12-19', '2026-12-20')).toEqual([]);
  });
});
