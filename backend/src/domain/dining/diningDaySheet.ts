import type { IsoDate } from '../time/isoDate.js';

/** Celda de la hoja: un texto literal (nunca una fórmula), un número o una celda vacía. */
export type SheetCell =
  | { readonly kind: 'text'; readonly value: string }
  | { readonly kind: 'number'; readonly value: number }
  | { readonly kind: 'empty' };

/** Un tipo de comida del catálogo del colegio, ya en el orden de las columnas. */
export interface DaySheetMealType {
  readonly id: string;
  readonly name: string;
}

/** Una clase de la hoja (las del desglose por clase del informe de ese día, en su orden). */
export interface DaySheetClass {
  readonly classId: string;
  readonly className: string;
  readonly courseName: string;
}

/** Asistentes de una clase con un tipo de comida (`mealTypeId` nulo: sin tipo). */
export interface DaySheetCount {
  readonly classId: string;
  readonly mealTypeId: string | null;
  readonly attendees: number;
}

export interface BuildDiningDaySheetInput {
  readonly date: IsoDate;
  readonly mealTypes: readonly DaySheetMealType[];
  readonly classes: readonly DaySheetClass[];
  readonly counts: readonly DaySheetCount[];
}

export interface DiningDaySheet {
  /** Matriz rectangular de celdas: la fila 1 con la fecha, la 2 con la cabecera, una por clase y la fila «TOTAL». */
  readonly rows: readonly (readonly SheetCell[])[];
  /** Número de filas de clase (sin la cabecera ni la fila «TOTAL»). */
  readonly rowCount: number;
}

// Los textos de la hoja son un documento del colegio para cocina, no la interfaz: siempre en castellano.
const OBSERVATIONS = 'Observaciones';
const WITHOUT_MEAL_TYPE = 'Sin tipo de comida';
const TOTAL = 'TOTAL';

const EMPTY: SheetCell = { kind: 'empty' };

const text = (value: string): SheetCell => ({ kind: 'text', value });

/** Un recuento: 0 deja la celda vacía, salvo en las columnas «TOTAL», que lo muestran (`keepZero`). */
const count = (value: number, keepZero = false): SheetCell =>
  value === 0 && !keepZero ? EMPTY : { kind: 'number', value };

/** `AAAA-MM-DD` → `DD/MM/AAAA`. */
function formatDate(date: IsoDate): string {
  const [year, month, day] = date.split('-');
  return `${day}/${month}/${year}`;
}

/**
 * Construye la hoja del informe de un día (US-COMEDOR-20): una columna por tipo de comida (más «Sin tipo de
 * comida» solo si algún asistente no lo tiene), una fila por clase y la fila «TOTAL». Un tipo que no está
 * en el catálogo cuenta como «sin tipo». Los recuentos de una clase que no está en `classes` se ignoran.
 * Función pura: no lee nada ni conoce a Google.
 */
export function buildDiningDaySheet(input: BuildDiningDaySheetInput): DiningDaySheet {
  const typeIds = new Set(input.mealTypes.map((mealType) => mealType.id));
  const classIds = new Set(input.classes.map((schoolClass) => schoolClass.classId));

  // Asistentes por clase y por columna de tipo; la columna `null` es «sin tipo».
  const byClass = new Map<string, Map<string | null, number>>();
  let withoutType = 0;
  for (const entry of input.counts) {
    if (!classIds.has(entry.classId)) {
      continue;
    }
    const column =
      entry.mealTypeId !== null && typeIds.has(entry.mealTypeId) ? entry.mealTypeId : null;
    const columns = byClass.get(entry.classId) ?? new Map<string | null, number>();
    columns.set(column, (columns.get(column) ?? 0) + entry.attendees);
    byClass.set(entry.classId, columns);
    if (column === null) {
      withoutType += entry.attendees;
    }
  }

  const columns: (string | null)[] = input.mealTypes.map((mealType) => mealType.id);
  if (withoutType > 0) {
    columns.push(null);
  }
  const width = 1 + columns.length * 2 + 1;

  const dateRow: SheetCell[] = [text(formatDate(input.date))];
  while (dateRow.length < width) {
    dateRow.push(EMPTY);
  }

  const header: SheetCell[] = [EMPTY];
  for (const column of columns) {
    const name =
      column === null ? WITHOUT_MEAL_TYPE : input.mealTypes.find((m) => m.id === column)?.name;
    header.push(text(name ?? WITHOUT_MEAL_TYPE), text(OBSERVATIONS));
  }
  header.push(text(TOTAL));

  const columnTotals = new Map<string | null, number>();
  let grandTotal = 0;
  const classRows = input.classes.map((schoolClass): SheetCell[] => {
    const counts = byClass.get(schoolClass.classId);
    const row: SheetCell[] = [text(`${schoolClass.courseName} ${schoolClass.className}`)];
    let classTotal = 0;
    for (const column of columns) {
      const value = counts?.get(column) ?? 0;
      classTotal += value;
      columnTotals.set(column, (columnTotals.get(column) ?? 0) + value);
      row.push(count(value), EMPTY);
    }
    grandTotal += classTotal;
    row.push(count(classTotal, true));
    return row;
  });

  const totalRow: SheetCell[] = [text(TOTAL)];
  for (const column of columns) {
    totalRow.push(count(columnTotals.get(column) ?? 0), EMPTY);
  }
  totalRow.push(count(grandTotal, true));

  return { rows: [dateRow, header, ...classRows, totalRow], rowCount: classRows.length };
}
