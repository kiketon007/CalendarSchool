import type { TFunction } from 'i18next';
import type {
  DiningReport,
  DiningReportDay,
  DiningReportDayClass,
  DiningReportDayMealType,
} from '../services/diningReportsService';
import { formatEuros } from './euros';
import { groupDaysByMonth, monthNotes } from './diningReportMonths';
import { monthTitle } from './diningReportRanges';
import { formatIsoDate } from './isoDates';
import { escapeHtml, slugOf, type ExportedFile } from './scheduleExport';
import { SUBJECT_COLOR_STYLES } from './subjectColors';

export interface DiningReportFileOptions {
  /** La pestaña «Calendario» (US-COMEDOR-7): una tabla de meses en lugar de la de días. La indica la página. */
  byMonth?: boolean;
}

/** Los estilos del documento: la tabla, el color exacto al imprimir y una hoja A4. */
export const HTML_STYLES = `
body { font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; color: #212529; margin: 1.5rem; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
h1 { font-size: 1.5rem; margin: 0 0 0.25rem; }
h2 { font-size: 1.15rem; margin: 1.25rem 0 0.25rem; }
p { margin: 0 0 0.5rem; }
.totals { display: flex; gap: 2rem; margin: 0.75rem 0; }
.totals div { border: 1px solid #adb5bd; padding: 0.5rem 0.75rem; }
.totals strong { display: block; font-size: 1.4rem; }
table { border-collapse: collapse; width: 100%; margin: 0.5rem 0 1rem; }
caption { text-align: left; font-weight: 600; padding: 0.25rem 0; }
th, td { border: 1px solid #adb5bd; padding: 0.3rem 0.5rem; text-align: left; font-size: 0.9rem; }
thead th { background-color: #e9ecef; }
td.number, th.number { text-align: right; }
tr { break-inside: avoid; }
.note { color: #495057; font-size: 0.85rem; }
.meal-type { display: inline-block; padding: 0.1rem 0.5rem; border: 1px solid; border-radius: 0.25rem; }
@page { size: A4; margin: 15mm; }
`;

/** El nombre del fichero: el calendario y el rango, sin tildes ni identificadores. */
function fileNameOf(report: DiningReport): string {
  const slug = slugOf(report.calendar.name);
  const range = report.from === report.to ? report.from : `${report.from}_${report.to}`;
  return `informe-comedor-${slug === '' ? 'calendario' : slug}-${range}.html`;
}

function cell(text: string, number = false): string {
  return `<td${number ? ' class="number"' : ''}>${escapeHtml(text)}</td>`;
}

function head(label: string, number = false): string {
  return `<th scope="col"${number ? ' class="number"' : ''}>${escapeHtml(label)}</th>`;
}

/**
 * El documento HTML del informe: autónomo (un único `<style>`, sin scripts ni recursos externos), con las mismas
 * cifras que la pantalla y preparado para imprimir en una hoja A4. Se construye como texto, con todo escapado. Un
 * informe de un solo día (`from` igual a `to`) lleva los asistentes «Por tipo de comida» (US-COMEDOR-11) y el
 * desglose «Clases del día», y no la tabla «Clases» (la repetiría), y sin días de comedor solo dice que no los hay; los demás rangos llevan días y clases. Con `byMonth`
 * (la pestaña «Calendario», US-COMEDOR-7) la tabla de días se sustituye por una de meses con sus cifras y avisos.
 */
export function diningReportFile(
  report: DiningReport,
  t: TFunction,
  locale: string,
  options: DiningReportFileOptions = {},
): ExportedFile {
  const { totals } = report;
  const euros = (cents: number) => formatEuros(cents, locale);
  const date = (day: string) => formatIsoDate(day, locale);
  const title = t('dining.report.export.docTitle', {
    calendar: report.calendar.name,
    interpolation: { escapeValue: false },
  });

  const notes: string[] = [];
  if (report.calendar.archivedAt !== null) {
    notes.push(t('dining.report.export.archived'));
  }
  if (report.upToToday) {
    notes.push(t('dining.report.cards.upToToday'));
  }
  if (totals.daysWithoutList > 0) {
    notes.push(t('dining.report.cards.daysWithoutList', { count: totals.daysWithoutList }));
  }
  if (totals.incompleteDays > 0) {
    notes.push(t('dining.report.cards.incompleteDays', { count: totals.incompleteDays }));
  }
  notes.push(t('dining.report.export.note'));

  const dayRow = (day: DiningReportDay) =>
    `<tr>${cell(date(day.date))}${cell(t(`dining.report.status.${day.status}`))}${cell(String(day.attendees), true)}${cell(euros(day.priceCents), true)}${cell(euros(day.costCents), true)}</tr>`;
  const days = `<table><caption>${escapeHtml(t('dining.report.tables.daysTitle'))}</caption><thead><tr>${head(t('dining.report.tables.date'))}${head(t('dining.report.tables.status'))}${head(t('dining.report.tables.attendees'), true)}${head(t('dining.report.tables.price'), true)}${head(t('dining.report.tables.cost'), true)}</tr></thead><tbody>${report.days.map(dayRow).join('')}</tbody></table>`;

  const classRows = report.classes.map(
    (schoolClass) =>
      `<tr>${cell(t('dining.report.tables.classOption', { course: schoolClass.courseName, class: schoolClass.className, interpolation: { escapeValue: false } }))}${cell(String(schoolClass.attendees), true)}${cell(euros(schoolClass.costCents), true)}</tr>`,
  );
  const classes = `<table><caption>${escapeHtml(t('dining.report.tables.classesTitle'))}</caption><thead><tr>${head(t('dining.report.tables.class'))}${head(t('dining.report.tables.attendees'), true)}${head(t('dining.report.tables.cost'), true)}</tr></thead><tbody>${classRows.join('')}</tbody></table>`;

  const isSingleDay = report.from === report.to;
  const breakdown = isSingleDay ? (report.days[0]?.classes ?? null) : null;
  const dayClassRow = (row: DiningReportDayClass) =>
    `<tr>${cell(t('dining.report.tables.classOption', { course: row.courseName, class: row.className, interpolation: { escapeValue: false } }))}${cell(row.listed ? t('dining.report.day.listed') : t('dining.report.day.notListed'))}${cell(String(row.attendees), true)}${cell(euros(row.costCents), true)}</tr>`;
  const perClass =
    breakdown === null
      ? ''
      : `<table><caption>${escapeHtml(t('dining.report.day.title'))}</caption><thead><tr>${head(t('dining.report.tables.class'))}${head(t('dining.report.tables.status'))}${head(t('dining.report.tables.attendees'), true)}${head(t('dining.report.tables.cost'), true)}</tr></thead><tbody>${breakdown.map(dayClassRow).join('')}</tbody></table>`;

  // US-COMEDOR-11: los asistentes del día por tipo de comida, con el color de cada tipo (el nombre siempre escrito).
  const mealTypeRows = isSingleDay ? (report.days[0]?.mealTypes ?? null) : null;
  const mealTypeCell = ({ mealType }: DiningReportDayMealType) => {
    if (mealType === null) {
      return cell(t('dining.report.mealTypes.none'));
    }
    const { background, text, border } = SUBJECT_COLOR_STYLES[mealType.color];
    return `<td><span class="meal-type" style="background-color: ${background}; color: ${text}; border-color: ${border};">${escapeHtml(mealType.name)}</span></td>`;
  };
  let perMealType = '';
  if (mealTypeRows !== null) {
    perMealType =
      mealTypeRows.length === 0
        ? `<p>${escapeHtml(t('dining.report.mealTypes.empty'))}</p>`
        : `<table><caption>${escapeHtml(t('dining.report.mealTypes.title'))}</caption><thead><tr>${head(t('dining.report.mealTypes.type'))}${head(t('dining.report.tables.attendees'), true)}</tr></thead><tbody>${mealTypeRows.map((row) => `<tr>${mealTypeCell(row)}${cell(String(row.attendees), true)}</tr>`).join('')}</tbody></table>`;
  }

  const monthRows = groupDaysByMonth(report.days, report.today).map(
    (month) =>
      `<tr>${cell(monthTitle(month.key, locale))}${cell(String(month.days.length), true)}${cell(String(month.attendees), true)}${cell(euros(month.costCents), true)}${cell(monthNotes(month, t))}</tr>`,
  );
  const months = `<table><caption>${escapeHtml(t('dining.report.months.title'))}</caption><thead><tr>${head(t('dining.report.months.month'))}${head(t('dining.report.months.days'), true)}${head(t('dining.report.tables.attendees'), true)}${head(t('dining.report.tables.cost'), true)}${head(t('dining.report.months.notes'))}</tr></thead><tbody>${monthRows.join('')}</tbody></table>`;

  const noDays = `<p>${escapeHtml(t('dining.report.tables.noDays'))}</p>`;
  let tables: string;
  if (!isSingleDay) {
    tables = `${options.byMonth === true ? months : days}\n${classes}`;
  } else if (report.days.length === 0) {
    tables = noDays;
  } else {
    tables = `${perMealType}\n${perClass}\n${days}`;
  }

  const content = `<!doctype html>
<html lang="${escapeHtml(locale)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${HTML_STYLES}</style>
</head>
<body>
<h1>${escapeHtml(title)}</h1>
<p>${escapeHtml(t('dining.report.periodOf', { from: date(report.from), to: date(report.to) }))}</p>
<div class="totals"><div>${escapeHtml(t('dining.report.cards.attendees'))}<strong>${String(totals.attendees)}</strong></div><div>${escapeHtml(t('dining.report.cards.cost'))}<strong>${escapeHtml(euros(totals.costCents))}</strong></div></div>
${notes.map((note) => `<p class="note">${escapeHtml(note)}</p>`).join('\n')}
${tables}
</body>
</html>
`;
  return { fileName: fileNameOf(report), mimeType: 'text/html;charset=utf-8', content };
}
