import fixtures from '../../../test-fixtures/meal-type-fields.json';

/**
 * Valor de la tabla compartida: texto, ausente (`null`), texto generado por repetición o un valor
 * literal (`{ raw }`) para lo que no es texto.
 */
type FixtureValue =
  | string
  | null
  | { repeat: string; times: number; prefix?: string; suffix?: string }
  | { raw: unknown };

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

/**
 * Ejemplos válidos e inválidos del nombre de un tipo de comida, de la tabla
 * `test-fixtures/meal-type-fields.json` que comparte con los tests del backend para que ambos validen igual.
 */
export function mealTypeNameCases(): {
  valid: unknown[];
  invalid: { value: unknown; code: string }[];
} {
  return {
    valid: fixtures.name.valid.map((value) => expand(value as FixtureValue)),
    invalid: fixtures.name.invalid.map(({ value, code }) => ({
      value: expand(value as FixtureValue),
      code,
    })),
  };
}

/** Pares `{ input, clean }`: el nombre tal como se escribe y el nombre limpio que se guarda. */
export const cleanedNames: readonly { input: string; clean: string }[] = fixtures.cleaned;

/** Listas ya en el orden alfabético del castellano en que se muestran. */
export const orderedNames: readonly (readonly string[])[] = fixtures.order;
