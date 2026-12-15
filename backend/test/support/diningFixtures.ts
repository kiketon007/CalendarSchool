import fixtures from '../../../test-fixtures/dining-calendar-fields.json' with { type: 'json' };

/** Valor de la tabla compartida: texto, ausente (`null`), repetición o un valor literal (`{ raw }`). */
type FixtureValue =
  | string
  | null
  | { repeat: string; times: number; prefix?: string; suffix?: string }
  | { raw: unknown };

export type DiningTextField = 'name' | 'date' | 'priceCents' | 'closedDay';

export interface InvalidCase {
  /** `undefined` si el campo está ausente. */
  value: unknown;
  code: string;
}

interface FieldFixture {
  valid: FixtureValue[];
  invalid: { value: FixtureValue; code: string }[];
}

function expand(value: FixtureValue): unknown {
  if (value === null) {
    return undefined;
  }
  if (typeof value === 'string') {
    return value;
  }
  if ('raw' in value) {
    return value.raw;
  }
  return `${value.prefix ?? ''}${value.repeat.repeat(value.times)}${value.suffix ?? ''}`;
}

/** Ejemplos válidos e inválidos de un campo de la tabla compartida con el frontend. */
export function diningFieldCases(field: DiningTextField): {
  valid: unknown[];
  invalid: InvalidCase[];
} {
  const { valid, invalid } = (fixtures as unknown as Record<string, FieldFixture>)[
    field
  ] as FieldFixture;
  return {
    valid: valid.map(expand),
    invalid: invalid.map(({ value, code }) => ({ value: expand(value), code })),
  };
}

export interface PeriodCase {
  start: string;
  end: string;
  /** Error de `endDate`; ausente en los válidos. */
  code?: string;
}

/** Parejas de fechas válidas por separado: las que forman un periodo válido y las que no. */
export function diningPeriodCases(): { valid: PeriodCase[]; invalid: PeriodCase[] } {
  return fixtures.period;
}

/** Longitudes de la lista de días sin comedor: las válidas y las que dan `INVALID_LENGTH`. */
export function diningClosedDaysLengths(): { valid: number[]; invalid: number[] } {
  return {
    valid: fixtures.closedDaysLength.valid,
    invalid: fixtures.closedDaysLength.invalid.map(({ value }) => value),
  };
}
