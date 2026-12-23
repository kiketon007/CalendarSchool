import type { TFunction } from 'i18next';
import type { DiningClassList, DiningClassListStudent } from '../services/diningReportsService';
import { HTML_STYLES } from './diningReportExport';
import { formatIsoDate } from './isoDates';
import { mealTypeChipHtml } from './mealTypeChipHtml';
import { escapeHtml, slugOf, type ExportedFile } from './scheduleExport';

/** Las observaciones largas se parten en varias líneas dentro de la hoja A4. */
const LIST_STYLES = `${HTML_STYLES}td.obs { white-space: pre-wrap; overflow-wrap: anywhere; }
`;

function cell(text: string, className?: string): string {
  return `<td${className === undefined ? '' : ` class="${className}"`}>${escapeHtml(text)}</td>`;
}

function head(label: string): string {
  return `<th scope="col">${escapeHtml(label)}</th>`;
}

/**
 * El documento HTML de la lista de una clase un día (US-COMEDOR-6): autónomo (un único `<style>`, sin scripts ni
 * recursos externos), preparado para una hoja A4 y construido como texto con todo escapado. Lleva el nombre del
 * calendario, el curso y la clase del día en que se pasó lista, la fecha, el total y los alumnos en el orden en
 * que llegan (el de la pantalla), con el tipo de comida sobre el fondo de su color (US-COMEDOR-12), las observaciones
 * y la marca «Añadido»; la beca no se muestra. Un alumno borrado sale como «Alumno borrado», sin más datos.
 */
export function diningClassListFile(
  calendarName: string,
  classList: DiningClassList,
  t: TFunction,
  locale: string,
): ExportedFile {
  const name = `${classList.courseName} ${classList.className}`;
  const title = t('dining.report.classList.docTitle', {
    name,
    interpolation: { escapeValue: false },
  });
  const date = formatIsoDate(classList.date, locale);

  const row = (student: DiningClassListStudent): string => {
    const marks = student.added ? t('dining.report.classList.added') : '';
    if (student.deleted) {
      return `<tr>${cell(t('dining.report.classList.deleted'))}${cell('')}${cell('', 'obs')}${cell(marks)}</tr>`;
    }
    const fullName = `${student.lastName ?? ''}, ${student.firstName ?? ''}`;
    const mealType =
      student.mealType === null ? cell('') : `<td>${mealTypeChipHtml(student.mealType)}</td>`;
    return `<tr>${cell(fullName)}${mealType}${cell(student.observations ?? '', 'obs')}${cell(marks)}</tr>`;
  };
  const table = `<table><caption>${escapeHtml(t('dining.report.classList.listLabel', { name, interpolation: { escapeValue: false } }))}</caption><thead><tr>${head(t('dining.report.classList.student'))}${head(t('dining.report.classList.foodType'))}${head(t('dining.report.classList.observations'))}${head(t('dining.report.classList.marks'))}</tr></thead><tbody>${classList.students.map(row).join('')}</tbody></table>`;

  const content = `<!doctype html>
<html lang="${escapeHtml(locale)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${LIST_STYLES}</style>
</head>
<body>
<h1>${escapeHtml(title)}</h1>
<p>${escapeHtml(t('dining.report.classList.calendar', { name: calendarName, interpolation: { escapeValue: false } }))}</p>
<p>${escapeHtml(t('dining.report.classList.dayOf', { date, interpolation: { escapeValue: false } }))}</p>
<div class="totals"><div>${escapeHtml(t('dining.report.cards.attendees'))}<strong>${String(classList.attendees)}</strong></div></div>
<p class="note">${escapeHtml(t('dining.report.classList.note'))}</p>
${table}
</body>
</html>
`;
  return {
    fileName: `lista-comedor-${slugOf(name) || 'clase'}-${classList.date}.html`,
    mimeType: 'text/html;charset=utf-8',
    content,
  };
}
