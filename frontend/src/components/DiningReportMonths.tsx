import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { DiningReport, DiningReportDay } from '../services/diningReportsService';
import { groupDaysByMonth, monthNotes, type DiningReportMonth } from '../utils/diningReportMonths';
import { monthLabel, monthTitle } from '../utils/diningReportRanges';
import { DiningDayStatus } from './DiningDayStatus';

export interface DiningReportMonthsProps {
  report: DiningReport;
  /** Desde 768 px, tabla; por debajo, tarjetas. */
  wide: boolean;
  euros: (cents: number) => string;
  date: (value: string) => string;
}

const TOGGLE_STYLE = { minHeight: '2.75rem' } as const;

/**
 * «Días de comedor» de la pestaña «Calendario» agrupado por meses (US-COMEDOR-7): una fila por mes con días de
 * comedor, con sus días, asistentes, coste y avisos (siempre como texto), calculada en el navegador con los días
 * del informe. Cada mes se despliega con un botón (`aria-expanded`, `aria-controls`) que muestra sus días debajo,
 * con los mismos datos que la tabla de días; varios pueden estar abiertos a la vez. Los meses abiertos son estado
 * local: empiezan plegados y no van a la dirección. Los días de un mes plegado no se pintan.
 */
export function DiningReportMonths({ report, wide, euros, date }: DiningReportMonthsProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  const baseId = useId();
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const months = groupDaysByMonth(report.days, report.today);

  function toggle(key: string) {
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  const panelId = (month: DiningReportMonth) => `${baseId}-${month.key}`;
  const toggleButton = (month: DiningReportMonth) => (
    <button
      type="button"
      className="btn btn-link p-0 text-start fw-semibold"
      style={TOGGLE_STYLE}
      aria-expanded={open.has(month.key)}
      aria-controls={panelId(month)}
      aria-label={t('dining.report.months.toggle', {
        month: monthLabel(month.key, language),
        interpolation: { escapeValue: false },
      })}
      onClick={() => {
        toggle(month.key);
      }}
    >
      {monthTitle(month.key, language)}
    </button>
  );

  const dayTable = (month: DiningReportMonth) => (
    <table className="table table-sm align-middle mb-0">
      <caption className="visually-hidden">{monthTitle(month.key, language)}</caption>
      <thead>
        <tr>
          <th scope="col">{t('dining.report.tables.date')}</th>
          <th scope="col">{t('dining.report.tables.status')}</th>
          <th scope="col" className="text-end">
            {t('dining.report.tables.attendees')}
          </th>
          <th scope="col" className="text-end">
            {t('dining.report.tables.price')}
          </th>
          <th scope="col" className="text-end">
            {t('dining.report.tables.cost')}
          </th>
        </tr>
      </thead>
      <tbody>
        {month.days.map((day) => (
          <tr key={day.date}>
            <th scope="row">{date(day.date)}</th>
            <td>
              <DiningDayStatus day={day} />
            </td>
            <td className="text-end">{day.attendees}</td>
            <td className="text-end">{euros(day.priceCents)}</td>
            <td className="text-end">{euros(day.costCents)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  const dayCard = (day: DiningReportDay) => (
    <li key={day.date} className="border rounded p-2">
      <h4 className="h6 mb-1">
        {date(day.date)} <DiningDayStatus day={day} />
      </h4>
      <p className="mb-0">
        {t('dining.report.tables.attendees')}: {day.attendees} · {t('dining.report.tables.price')}:{' '}
        {euros(day.priceCents)} · {t('dining.report.tables.cost')}: {euros(day.costCents)}
      </p>
    </li>
  );

  if (wide) {
    return (
      <table className="table align-middle mb-0" aria-labelledby="dining-report-days-title">
        <thead>
          <tr>
            <th scope="col">{t('dining.report.months.month')}</th>
            <th scope="col" className="text-end">
              {t('dining.report.months.days')}
            </th>
            <th scope="col" className="text-end">
              {t('dining.report.tables.attendees')}
            </th>
            <th scope="col" className="text-end">
              {t('dining.report.tables.cost')}
            </th>
            <th scope="col">{t('dining.report.months.notes')}</th>
          </tr>
        </thead>
        {months.map((month) => (
          <tbody key={month.key}>
            <tr>
              <th scope="row">{toggleButton(month)}</th>
              <td className="text-end">{month.days.length}</td>
              <td className="text-end">{month.attendees}</td>
              <td className="text-end">{euros(month.costCents)}</td>
              <td>{monthNotes(month, t)}</td>
            </tr>
            <tr id={panelId(month)} hidden={!open.has(month.key)}>
              <td colSpan={5} className="bg-body-tertiary">
                {open.has(month.key) && dayTable(month)}
              </td>
            </tr>
          </tbody>
        ))}
      </table>
    );
  }

  return (
    <ul className="list-unstyled d-grid gap-2 mb-0" aria-labelledby="dining-report-days-title">
      {months.map((month) => (
        <li key={month.key} className="border rounded p-2">
          <h3 className="h6 mb-1">{toggleButton(month)}</h3>
          <p className="mb-1">
            {t('dining.report.months.dayCount', { count: month.days.length })} ·{' '}
            {t('dining.report.tables.attendees')}: {month.attendees} ·{' '}
            {t('dining.report.tables.cost')}: {euros(month.costCents)}
          </p>
          <p className="mb-0">{monthNotes(month, t)}</p>
          <div id={panelId(month)} hidden={!open.has(month.key)}>
            {open.has(month.key) && (
              <ul className="list-unstyled d-grid gap-2 mt-2 mb-0">{month.days.map(dayCard)}</ul>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
