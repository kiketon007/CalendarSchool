import i18n from 'i18next';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import '../i18n/i18n';
import { classListOf } from '../testSupport/dining';
import { diningClassListFile } from './diningClassListExport';

const t = i18n.t.bind(i18n);

describe('diningClassListFile', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(async () => {
    await i18n.changeLanguage('es');
  });

  it('is named after the course, the class and the day, without accents or identifiers', () => {
    const { fileName } = diningClassListFile('2026-2027', classListOf(), t, 'es');

    expect(fileName).toBe('lista-comedor-1o-primaria-a-2026-11-09.html');
  });

  it('is an HTML document, standalone and printable in A4, without scripts, buttons or external resources', () => {
    const { mimeType, content } = diningClassListFile('2026-2027', classListOf(), t, 'es');

    expect(mimeType).toBe('text/html;charset=utf-8');
    expect(content.startsWith('<!doctype html>')).toBe(true);
    expect(content).toContain('<html lang="es">');
    expect(content).toContain('@page { size: A4');
    expect(content).not.toMatch(/<script|<button|<link|<img|<iframe|https?:\/\//u);
    expect((content.match(/<style>/gu) ?? []).length).toBe(1);
  });

  it('carries the calendar, the course and class of the day, the date and the total', () => {
    const { content } = diningClassListFile('2026-2027', classListOf(), t, 'es');

    expect(content).toContain('<h1>Lista del comedor · 1º Primaria A</h1>');
    expect(content).toContain('Calendario: 2026-2027');
    expect(content).toMatch(/Día: 9 nov.* 2026/u);
    expect(content).toContain('<strong>3</strong>');
  });

  it('lists the students in the order it receives them with their data and marks', () => {
    const { content } = diningClassListFile('2026-2027', classListOf(), t, 'es');

    const luis = content.indexOf('Abad, Luis');
    const ana = content.indexOf('García López, Ana');
    const deleted = content.indexOf('Alumno borrado');
    expect(luis).toBeGreaterThan(-1);
    expect(ana).toBeGreaterThan(luis);
    expect(deleted).toBeGreaterThan(ana);
    expect(content).toContain('Sin gluten');
    expect(content).toContain('Alergia a las nueces');
    expect(content).toContain('Beca');
    expect(content).toContain('Añadido');
    expect(content).toContain('<caption>');
  });

  it('shows a deleted student without any data of the record', () => {
    const only = classListOf({
      attendees: 1,
      students: [
        {
          studentId: 'x',
          deleted: true,
          lastName: null,
          firstName: null,
          foodType: null,
          observations: null,
          scholarship: null,
          added: false,
        },
      ],
    });

    const { content } = diningClassListFile('2026-2027', only, t, 'es');

    expect(content).toContain('Alumno borrado');
    expect(content).not.toContain('<td>Beca</td>');
    expect(content).not.toContain('null');
  });

  it('marks nothing for a student without scholarship and not added, and leaves the empty fields empty', () => {
    const plain = classListOf({
      attendees: 1,
      students: [
        {
          studentId: 'x',
          deleted: false,
          lastName: 'Mora',
          firstName: 'Pablo',
          foodType: null,
          observations: null,
          scholarship: false,
          added: false,
        },
      ],
    });

    const { content } = diningClassListFile('2026-2027', plain, t, 'es');

    expect(content).toContain('<td>Mora, Pablo</td><td></td><td class="obs"></td><td></td>');
  });

  it('escapes every text and lets long observations wrap', () => {
    const risky = classListOf({
      className: '<b>A</b>',
      attendees: 1,
      students: [
        {
          studentId: 'x',
          deleted: false,
          lastName: 'O"Brien <script>',
          firstName: 'Ana & Co',
          foodType: '<i>vegana</i>',
          observations: '<script>alert(1)</script>'.concat('x'.repeat(2000)),
          scholarship: true,
          added: false,
        },
      ],
    });

    const { content, fileName } = diningClassListFile('<Colegio> & "Uno"', risky, t, 'es');

    expect(content).not.toContain('<script>');
    expect(content).not.toContain('<b>A</b>');
    expect(content).toContain('&lt;script&gt;');
    expect(content).toContain('&lt;Colegio&gt; &amp; &quot;Uno&quot;');
    expect(content).toContain('Ana &amp; Co');
    expect(content).toMatch(/\.obs \{[^}]*white-space: pre-wrap[^}]*overflow-wrap: anywhere/u);
    expect(fileName).toBe('lista-comedor-1o-primaria-b-a-b-2026-11-09.html');
  });

  it('is written in English with the amounts and dates of that language', async () => {
    await i18n.changeLanguage('en');

    const { content } = diningClassListFile('2026-2027', classListOf(), t, 'en');

    expect(content).toContain('<html lang="en">');
    expect(content).toContain('Canteen list · 1º Primaria A');
    expect(content).toContain('Calendar: 2026-2027');
    expect(content).toContain('Scholarship');
    expect(content).toContain('Deleted student');
  });
});
