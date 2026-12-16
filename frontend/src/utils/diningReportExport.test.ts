import i18n from 'i18next';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import '../i18n/i18n';
import { reportOf } from '../testSupport/dining';
import { diningReportFile } from './diningReportExport';

const t = i18n.t.bind(i18n);

describe('diningReportFile', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('es');
  });
  afterEach(async () => {
    await i18n.changeLanguage('es');
  });

  it('is an HTML document, standalone and printable in A4, without scripts, buttons or external resources', () => {
    const { mimeType, content } = diningReportFile(reportOf(), t, 'es');

    expect(mimeType).toBe('text/html;charset=utf-8');
    expect(content.startsWith('<!doctype html>')).toBe(true);
    expect(content).toContain('<html lang="es">');
    expect(content).toContain('@page { size: A4');
    expect(content).not.toMatch(/<script|<button|<link|<img|<iframe|https?:\/\//u);
    expect((content.match(/<style>/gu) ?? []).length).toBe(1);
  });

  it('carries the figures of the screen: title, period, totals, days and classes', () => {
    const { content } = diningReportFile(reportOf(), t, 'es');

    expect(content).toContain('Recuentos y coste del comedor · 2026-2027');
    expect(content).toMatch(/Del 9 nov.* 2026 al 13 nov.* 2026/u);
    expect(content).toContain('27'); // asistentes
    expect(content).toContain('180,00'); // coste registrado
    expect(content).toContain('1 día de comedor pasado sin lista no suma');
    expect(content).toContain('Cifras hasta hoy');
    for (const status of ['Completo', 'Incompleto', 'Sin lista', 'Pendiente']) {
      expect(content).toContain(status);
    }
    expect(content).toContain('117,00'); // coste del 9 de noviembre
    expect(content).toContain('1º Primaria · A');
    expect(content).toContain('113,00'); // coste de la clase A
  });

  it('shows the breakdown by class for a report of one day, marking the ones without list', () => {
    const base = reportOf();
    const report = {
      ...base,
      from: '2026-11-10',
      to: '2026-11-10',
      days: [
        {
          ...(base.days[1] as (typeof base.days)[number]),
          classes: [
            {
              classId: 'a',
              className: 'A',
              courseName: '1º Primaria',
              listed: true,
              attendees: 5,
              costCents: 3500,
            },
            {
              classId: 'b',
              className: 'B',
              courseName: '1º Primaria',
              listed: false,
              attendees: 0,
              costCents: 0,
            },
          ],
        },
      ],
    };

    const { content } = diningReportFile(report, t, 'es');

    expect(content).toContain('Clases del día');
    expect(content).toContain('Con lista');
    expect(content).toContain('Sin lista');
  });

  it('escapes every text it writes', () => {
    const base = reportOf();
    const report = {
      ...base,
      calendar: { ...base.calendar, name: '<img src=x onerror=alert(1)>' },
      classes: [
        {
          classId: 'a',
          className: '<b>A</b>',
          courseName: '"1º" & Co',
          attendees: 1,
          costCents: 650,
        },
      ],
    };

    const { content } = diningReportFile(report, t, 'es');

    expect(content).not.toContain('<img');
    expect(content).not.toContain('<b>A</b>');
    expect(content).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(content).toContain('&quot;1º&quot; &amp; Co');
  });

  it('notes an archived calendar', () => {
    const base = reportOf();
    const { content } = diningReportFile(
      { ...base, calendar: { ...base.calendar, archivedAt: '2027-07-01T08:00:00.000Z' } },
      t,
      'es',
    );

    expect(content).toContain('Calendario archivado');
  });

  it('is written in English with English dates and euros', async () => {
    await i18n.changeLanguage('en');

    const { content } = diningReportFile(reportOf(), t, 'en');

    expect(content).toContain('<html lang="en">');
    expect(content).toContain('Canteen counts and cost · 2026-2027');
    expect(content).toContain('€180.00');
  });

  it('names the file after the calendar and the range, with no accents or ids', () => {
    expect(diningReportFile(reportOf(), t, 'es').fileName).toBe(
      'informe-comedor-2026-2027-2026-11-09_2026-11-13.html',
    );
    const base = reportOf();
    expect(
      diningReportFile(
        {
          ...base,
          calendar: { ...base.calendar, name: '2º Año Ñandú' },
          from: '2026-11-09',
          to: '2026-11-09',
        },
        t,
        'es',
      ).fileName,
    ).toBe('informe-comedor-2o-ano-nandu-2026-11-09.html');
  });
});
