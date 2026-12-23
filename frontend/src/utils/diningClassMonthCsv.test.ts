import i18n from 'i18next';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import '../i18n/i18n';
import { classMonthOf } from '../testSupport/dining';
import { diningClassMonthCsvFile } from './diningClassMonthCsv';

const t = i18n.t.bind(i18n);
const BOM = '﻿';

/** El contenido sin el BOM, partido en líneas y celdas por el separador (sin tener en cuenta las comillas). */
function linesOf(content: string): string[] {
  return content.replace(BOM, '').split('\r\n');
}

describe('diningClassMonthCsvFile', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(async () => {
    await i18n.changeLanguage('es');
  });

  it('is named after the course, the class and the month, without accents or identifiers', () => {
    const { fileName, mimeType } = diningClassMonthCsvFile(classMonthOf(), t);

    expect(fileName).toBe('asistencia-comedor-1o-primaria-a-2026-11.csv');
    expect(mimeType).toBe('text/csv;charset=utf-8');
  });

  it('starts with the BOM, separates with semicolons and ends every line with CRLF', () => {
    const { content } = diningClassMonthCsvFile(classMonthOf(), t);

    expect(content.startsWith(BOM)).toBe(true);
    expect(content.endsWith('\r\n')).toBe(true);
    expect(content.replace(/\r\n/gu, '')).not.toMatch(/[\r\n]/u);
    expect(linesOf(content)[0]?.split(';')).toHaveLength(9);
  });

  it('has a header with the student, the meal type, a column per day with its date and the days', () => {
    const [header] = linesOf(diningClassMonthCsvFile(classMonthOf(), t).content);

    expect(header).toBe(
      'Alumno;Tipo de comida;2026-11-06;2026-11-09;2026-11-10;2026-11-11;2026-11-12;2026-11-13;Días',
    );
  });

  it('follows with the status of the days in full text, and nothing on the days with a list', () => {
    const lines = linesOf(diningClassMonthCsvFile(classMonthOf(), t).content);

    expect(lines[1]).toBe('Estado;;La clase no existía;;;Sin lista;Pendiente;Pendiente;');
  });

  it('has a row per student in the order of the screen, with the type, the marks and the total of days', () => {
    const lines = linesOf(diningClassMonthCsvFile(classMonthOf(), t).content);

    expect(lines[2]).toBe('"Abad, Luis";;;x;x;;;;2');
    expect(lines[3]).toBe('"García López, Ana";Sin gluten;;x;x;;;;2');
    expect(lines[4]).toBe('Alumno borrado;;;x;;;;;1');
  });

  it('ends with the attendees of each day with a list and the total of the class', () => {
    const lines = linesOf(diningClassMonthCsvFile(classMonthOf(), t).content);

    // Última línea vacía por el CRLF final.
    expect(lines.at(-1)).toBe('');
    expect(lines.at(-2)).toBe('Asistentes;;;3;2;;;;5');
  });

  it('quotes the cells that need it, doubling the quotes', () => {
    const month = classMonthOf({
      students: [
        {
          studentId: 's1',
          deleted: false,
          lastName: 'Pérez',
          firstName: 'Ana "Anita"; la mayor',
          mealType: { id: 'm', name: 'Sin "gluten"; leve', color: 'blue' },
          attendedDates: ['2026-11-09'],
        },
      ],
    });

    const lines = linesOf(diningClassMonthCsvFile(month, t).content);

    expect(lines[2]).toBe('"Pérez, Ana ""Anita""; la mayor";"Sin ""gluten""; leve";;x;;;;;1');
  });

  it.each(['=SUMA(A1)', '+1', '-1', '@cmd', '  =1+1', '\t=1'])(
    'starts with an apostrophe the text %j so a spreadsheet does not run it as a formula',
    (text) => {
      const month = classMonthOf({
        students: [
          {
            studentId: 's1',
            deleted: false,
            lastName: 'Pérez',
            firstName: 'Ana',
            mealType: { id: 'm', name: text, color: 'blue' },
            attendedDates: ['2026-11-09'],
          },
        ],
      });

      const row = linesOf(diningClassMonthCsvFile(month, t).content)[2] ?? '';

      expect(row).toContain(`;'${text};`);
    },
  );

  it('protects the name too, and never touches the dates or the numbers', () => {
    const month = classMonthOf({
      students: [
        {
          studentId: 's1',
          deleted: false,
          lastName: '=HYPERLINK("x")',
          firstName: 'Ana',
          mealType: null,
          attendedDates: ['2026-11-09'],
        },
      ],
    });

    const lines = linesOf(diningClassMonthCsvFile(month, t).content);

    expect(lines[2]?.startsWith(`"'=HYPERLINK(""x""), Ana";`)).toBe(true);
    expect(lines[0]).toContain(';2026-11-09;');
    expect(lines[0]).not.toContain("'2026");
    expect(lines[2]?.endsWith(';1')).toBe(true);
  });

  it('writes the texts and the statuses in English in English', async () => {
    await i18n.changeLanguage('en');

    const lines = linesOf(diningClassMonthCsvFile(classMonthOf(), t).content);

    expect(lines[0]?.startsWith('Student;Meal type;2026-11-06;')).toBe(true);
    expect(lines[0]?.endsWith(';Days')).toBe(true);
    expect(lines[1]).toBe('Status;;The class did not exist yet;;;No list;Pending;Pending;');
    expect(lines[4]).toBe('Deleted student;;;x;;;;;1');
    expect(lines.at(-2)?.startsWith('Attendees;')).toBe(true);
  });

  it('adds up the days of the students to the total of the class', () => {
    const month = classMonthOf();
    const { content } = diningClassMonthCsvFile(month, t);
    const rows = linesOf(content).slice(2, 2 + month.students.length);
    const total = rows.reduce((sum, row) => sum + Number(row.split(';').at(-1)), 0);

    expect(total).toBe(month.attendees);
  });
});
