import i18n from 'i18next';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import '../i18n/i18n';
import type { DiningReportDay } from '../services/diningReportsService';
import { calendarReportOf, reportOf } from '../testSupport/dining';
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

    expect(content).toContain('Informe del comedor · 2026-2027');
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

  describe('a report of one day', () => {
    const CLASSES_TABLE = '<caption>Clases</caption>';
    const DAY_CLASSES_TABLE = '<caption>Clases del día</caption>';
    const DAYS_TABLE = '<caption>Días de comedor</caption>';
    const NO_DAYS = 'No hay días de comedor en este periodo.';

    function dayReport(
      status: 'COMPLETE' | 'NO_LIST' | 'PENDING',
      attendees: number,
      costCents: number,
      classes: { listed: boolean; attendees: number; costCents: number }[],
      mealTypes: DiningReportDay['mealTypes'] = [],
    ) {
      const base = reportOf();
      return {
        ...base,
        from: '2026-11-09',
        to: '2026-11-09',
        days: [
          {
            date: '2026-11-09',
            status,
            attendees,
            priceCents: 650,
            costCents,
            classes: classes.map((row, index) => ({
              classId: `class-${index}`,
              className: index === 0 ? 'A' : 'B',
              courseName: '1º Primaria',
              ...row,
            })),
            mealTypes,
          },
        ],
        totals: {
          attendees,
          costCents,
          daysWithoutList: status === 'NO_LIST' ? 1 : 0,
          incompleteDays: 0,
          pendingDays: status === 'PENDING' ? 1 : 0,
        },
      };
    }

    it('does not repeat the «Classes» table, and keeps the figures and the day tables', () => {
      const report = dayReport('COMPLETE', 18, 11700, [
        { listed: true, attendees: 10, costCents: 6500 },
        { listed: true, attendees: 8, costCents: 5200 },
      ]);

      const { content } = diningReportFile(report, t, 'es');

      expect(content).not.toContain(CLASSES_TABLE);
      expect(content).toContain(DAY_CLASSES_TABLE);
      expect(content).toContain(DAYS_TABLE);
      expect(content).toContain('18');
      expect(content).toContain('117,00');
      expect(content).toContain('Completo');
      expect(content).toContain('1º Primaria · A');
      expect(content).toContain('65,00');
      expect(content).toContain('52,00');
    });

    it.each([
      ['a past day without any list', 'NO_LIST', 'Sin lista'],
      ['a pending day', 'PENDING', 'Pendiente'],
    ] as const)('is exported without «Classes» for %s', (_name, status, label) => {
      const report = dayReport(status, 0, 0, [{ listed: false, attendees: 0, costCents: 0 }]);

      const { content } = diningReportFile(report, t, 'es');

      expect(content).not.toContain(CLASSES_TABLE);
      expect(content).toContain(DAY_CLASSES_TABLE);
      expect(content).toContain(label);
      expect(content).toContain('0,00');
    });

    describe('attendees by meal type', () => {
      const MEAL_TYPES_TABLE = '<caption>Totales por tipo de comida</caption>';
      const rows = [
        { mealType: { id: 'a', name: 'Sin gluten', color: 'blue' as const }, attendees: 4 },
        { mealType: { id: 'b', name: 'Vegetariana', color: 'green' as const }, attendees: 3 },
        { mealType: null, attendees: 18 },
      ];
      const classRow = [{ listed: true, attendees: 25, costCents: 16250 }];

      it('has a table before the classes of the day, with the type, its color and the attendees', () => {
        const { content } = diningReportFile(
          dayReport('COMPLETE', 25, 16250, classRow, rows),
          t,
          'es',
        );

        expect(content).toContain(MEAL_TYPES_TABLE);
        expect(content.indexOf(MEAL_TYPES_TABLE)).toBeLessThan(content.indexOf(DAY_CLASSES_TABLE));
        expect(content.indexOf(MEAL_TYPES_TABLE)).toBeLessThan(content.indexOf(DAYS_TABLE));
        expect(content).toContain('<th scope="col">Tipo de comida</th>');
        expect(content).toMatch(
          /<td><span class="meal-type" style="background-color: #cfe2ff;[^"]*">Sin gluten<\/span><\/td><td class="number">4<\/td>/u,
        );
        expect(content).toMatch(
          /<td><span class="meal-type" style="background-color: #d1e7dd;[^"]*">Vegetariana<\/span><\/td><td class="number">3<\/td>/u,
        );
        expect(content).toMatch(/<td>Sin tipo de comida<\/td><td class="number">18<\/td>/u);
      });

      it('keeps the order of the rows and prints the colors exactly', () => {
        const { content } = diningReportFile(
          dayReport('COMPLETE', 25, 16250, classRow, rows),
          t,
          'es',
        );

        expect(content.indexOf('Sin gluten<')).toBeLessThan(content.indexOf('Vegetariana<'));
        expect(content.indexOf('Vegetariana<')).toBeLessThan(content.indexOf('Sin tipo de comida'));
        expect(content).toContain('print-color-adjust: exact');
      });

      it('says there are no attendees instead of an empty table', () => {
        const { content } = diningReportFile(dayReport('PENDING', 0, 0, classRow, []), t, 'es');

        expect(content).not.toContain(MEAL_TYPES_TABLE);
        expect(content).toContain('Ningún asistente este día');
      });

      it('escapes the name of the type', () => {
        const report = dayReport('COMPLETE', 1, 650, classRow, [
          {
            mealType: { id: 'a', name: 'Sin <b>gluten</b> & lactosa', color: 'red' },
            attendees: 1,
          },
        ]);

        const { content } = diningReportFile(report, t, 'es');

        expect(content).toContain('Sin &lt;b&gt;gluten&lt;/b&gt; &amp; lactosa');
        expect(content).not.toContain('<b>gluten</b>');
      });

      it('is in English in English', async () => {
        await i18n.changeLanguage('en');

        const { content } = diningReportFile(
          dayReport('COMPLETE', 25, 16250, classRow, rows),
          t,
          'en',
        );

        expect(content).toContain('<caption>Totals by meal type</caption>');
        expect(content).not.toContain('By meal type</caption>');
        expect(content).toContain('<th scope="col">Meal type</th>');
        expect(content).toContain('No meal type');
      });

      it('is not in the documents of a month, of the whole calendar or of a day without canteen', () => {
        const month = diningReportFile(reportOf(), t, 'es').content;
        const calendar = diningReportFile(calendarReportOf(), t, 'es', { byMonth: true }).content;
        const withoutCanteen = diningReportFile(
          { ...dayReport('COMPLETE', 0, 0, classRow, rows), days: [] },
          t,
          'es',
        ).content;

        for (const content of [month, calendar, withoutCanteen]) {
          expect(content).not.toContain('Totales por tipo de comida');
          expect(content).not.toContain('Ningún asistente este día');
        }
      });
    });

    it('says there are no canteen days, with no empty tables, for a day without canteen', () => {
      const base = reportOf();
      const report = {
        ...base,
        from: '2026-11-14',
        to: '2026-11-14',
        days: [],
        classes: [],
        totals: {
          attendees: 0,
          costCents: 0,
          daysWithoutList: 0,
          incompleteDays: 0,
          pendingDays: 0,
        },
      };

      const { content } = diningReportFile(report, t, 'es');

      expect(content).toContain(NO_DAYS);
      expect(content).toContain('0,00');
      expect(content).not.toContain(DAYS_TABLE);
      expect(content).not.toContain(DAY_CLASSES_TABLE);
      expect(content).not.toContain(CLASSES_TABLE);
      expect(content).not.toContain('<table');
    });

    it('says it in English for a day without canteen', async () => {
      await i18n.changeLanguage('en');
      const base = reportOf();

      const { content } = diningReportFile(
        {
          ...base,
          from: '2026-11-14',
          to: '2026-11-14',
          days: [],
          classes: [],
          totals: {
            attendees: 0,
            costCents: 0,
            daysWithoutList: 0,
            incompleteDays: 0,
            pendingDays: 0,
          },
        },
        t,
        'en',
      );

      expect(content).toContain(t('dining.report.tables.noDays'));
      expect(content).not.toContain('<table');
    });
  });

  it('keeps the «Classes» table for a range of several days, even with a single canteen day', () => {
    const base = reportOf();
    const report = { ...base, days: [base.days[0] as (typeof base.days)[number]] };

    const { content } = diningReportFile(report, t, 'es');

    expect(content).toContain('<caption>Clases</caption>');
    expect(content).toContain('<caption>Días de comedor</caption>');
  });

  it('keeps the «Classes» table and an empty days table for a range of several days without canteen days', () => {
    const base = reportOf();
    const report = {
      ...base,
      days: [],
      classes: [],
      totals: { attendees: 0, costCents: 0, daysWithoutList: 0, incompleteDays: 0, pendingDays: 0 },
    };

    const { content } = diningReportFile(report, t, 'es');

    expect(content).toContain('<caption>Clases</caption>');
    expect(content).toContain('<caption>Días de comedor</caption>');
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
    expect(content).toContain('Canteen report · 2026-2027');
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

  describe('the calendar tab, by month', () => {
    const report = calendarReportOf();

    it('carries a table of months with their figures and notes instead of the days', () => {
      const { content } = diningReportFile(report, t, 'es', { byMonth: true });

      expect(content).toContain('<caption>Meses</caption>');
      for (const month of ['Octubre de 2026', 'Noviembre de 2026', 'Enero de 2027']) {
        expect(content).toContain(month);
      }
      expect(content).toContain('1 sin lista · 1 incompleto · 2 pendientes · hasta hoy');
      expect(content).toContain('Completo');
      expect(content).toContain('143,00'); // coste de octubre
      expect(content).toContain('180,00'); // coste de noviembre
      expect(content).not.toContain(`<caption>${'Días de comedor'}</caption>`);
      expect(content).not.toMatch(/5 oct|9 nov/u);
    });

    it('keeps the title, the totals, the notes and the classes table', () => {
      const { content } = diningReportFile(report, t, 'es', { byMonth: true });

      expect(content).toContain('Informe del comedor · 2026-2027');
      expect(content).toContain('<strong>49</strong>');
      expect(content).toContain('323,00');
      expect(content).toContain('Cifras hasta hoy');
      expect(content).toContain('<caption>Clases</caption>');
    });

    it('notes an archived calendar', () => {
      const archived = calendarReportOf({
        calendar: { ...report.calendar, archivedAt: '2027-07-01T08:00:00.000Z' },
      });

      expect(diningReportFile(archived, t, 'es', { byMonth: true }).content).toContain(
        'Calendario archivado',
      );
    });

    it('keeps the table of days without the option, as the month tab', () => {
      const { content } = diningReportFile(report, t, 'es');

      expect(content).toContain('<caption>Días de comedor</caption>');
      expect(content).not.toContain('<caption>Meses</caption>');
    });

    it('is written in English', async () => {
      await i18n.changeLanguage('en');

      const { content } = diningReportFile(report, t, 'en', { byMonth: true });

      expect(content).toContain('October 2026');
      expect(content).toContain('Complete');
    });
  });
});
