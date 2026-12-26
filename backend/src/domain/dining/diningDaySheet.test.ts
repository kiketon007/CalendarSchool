import { describe, expect, it } from 'vitest';
import fixtures from '../../../../test-fixtures/dining-day-sheet.json' with { type: 'json' };
import { buildDiningDaySheet, type SheetCell } from './diningDaySheet.js';

/** Una celda de la tabla: texto, número o vacía (`null`). */
function cellOf(value: string | number | null): SheetCell {
  if (value === null) {
    return { kind: 'empty' };
  }
  return typeof value === 'number' ? { kind: 'number', value } : { kind: 'text', value };
}

describe('buildDiningDaySheet', () => {
  it.each(fixtures.cases)('$name', (fixtureCase) => {
    const sheet = buildDiningDaySheet({
      date: fixtureCase.date,
      mealTypes: fixtureCase.mealTypes,
      classes: fixtureCase.classes,
      counts: fixtureCase.counts,
    });

    expect(sheet.rows).toEqual(fixtureCase.expected.map((row) => row.map(cellOf)));
    expect(sheet.rowCount).toBe(fixtureCase.rowCount);
  });

  it('devuelve una matriz rectangular', () => {
    for (const fixtureCase of fixtures.cases) {
      const sheet = buildDiningDaySheet({
        date: fixtureCase.date,
        mealTypes: fixtureCase.mealTypes,
        classes: fixtureCase.classes,
        counts: fixtureCase.counts,
      });
      const widths = new Set(sheet.rows.map((row) => row.length));
      expect(widths.size, fixtureCase.name).toBe(1);
    }
  });
});
