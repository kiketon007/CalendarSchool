import type { TFunction } from 'i18next';
import type {
  DiningClassMonth,
  DiningClassMonthDay,
  DiningClassMonthStudent,
} from '../services/diningReportsService';
import { slugOf, type ExportedFile } from './scheduleExport';

/** Marca de orden de bytes: con ella Excel en castellano abre el fichero como UTF-8 y no pierde las tildes. */
const BOM = '﻿';
const SEPARATOR = ';';
const NEWLINE = '\r\n';

/** Una celda de texto que una hoja de cálculo ejecutaría como fórmula (también tras espacios o tabuladores). */
const FORMULA = /^[\t ]*[=+\-@]/u;

/**
 * Una celda de texto de una persona usuaria (un nombre o un tipo de comida): con un apóstrofo delante si una hoja
 * de cálculo la tomaría por una fórmula (`=`, `+`, `-` o `@`), para que no se ejecute (inyección de fórmulas).
 */
function safe(text: string): string {
  return FORMULA.test(text) ? `'${text}` : text;
}

/** Una celda: entre comillas, duplicándolas, si contiene el separador, comillas, comas o saltos de línea. */
function quote(text: string): string {
  return /[;",\r\n]/u.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

const line = (cells: readonly string[]) => cells.join(SEPARATOR) + NEWLINE;

function statusText(day: DiningClassMonthDay, t: TFunction): string {
  switch (day.status) {
    case 'NO_LIST':
      return t('dining.report.classMonth.noListFull');
    case 'PENDING':
      return t('dining.report.classMonth.pendingFull');
    case 'NOT_EXPECTED':
      return t('dining.report.classMonth.notExpectedFull');
    case 'LISTED':
      return '';
  }
}

function studentName(student: DiningClassMonthStudent, t: TFunction): string {
  return student.deleted
    ? t('dining.report.classList.deleted')
    : `${student.lastName ?? ''}, ${student.firstName ?? ''}`;
}

/**
 * El CSV de la cuadrícula de asistencia de una clase en un mes (US-COMEDOR-17), generado en el navegador con los
 * datos ya cargados: UTF-8 con BOM, `;` como separador y CRLF, que es lo que Excel en castellano abre sin
 * asistente. Lleva la cabecera (alumno, tipo de comida, una columna por día con su fecha y «Días»), una fila con el
 * estado de los días en texto completo, una fila por alumno en el orden de la pantalla (con su «x» en los días
 * que comió y el total) y la fila de asistentes por día con el total de la clase. Son datos de menores: no se
 * guarda ni se envía a ningún sitio, y los nombres y tipos de comida se protegen frente a las fórmulas.
 */
export function diningClassMonthCsvFile(classMonth: DiningClassMonth, t: TFunction): ExportedFile {
  const name = `${classMonth.courseName} ${classMonth.className}`;
  const dates = classMonth.days.map((day) => day.date);
  const header = [
    t('dining.report.classMonth.student'),
    t('dining.report.classMonth.csvMealType'),
    ...dates,
    t('dining.report.classMonth.daysColumn'),
  ];
  const status = [
    t('dining.report.classMonth.csvStatus'),
    '',
    ...classMonth.days.map((day) => statusText(day, t)),
    '',
  ];
  const students = classMonth.students.map((student) => {
    const attended = new Set(student.attendedDates);
    return [
      safe(studentName(student, t)),
      safe(student.mealType?.name ?? ''),
      ...dates.map((date) => (attended.has(date) ? 'x' : '')),
      String(student.attendedDates.length),
    ];
  });
  const totals = [
    t('dining.report.classMonth.attendeesRow'),
    '',
    ...classMonth.days.map((day) => (day.status === 'LISTED' ? String(day.attendees) : '')),
    String(classMonth.attendees),
  ];

  const rows = [header, status, ...students, totals];
  return {
    fileName: `asistencia-comedor-${slugOf(name) || 'clase'}-${classMonth.month}.csv`,
    mimeType: 'text/csv;charset=utf-8',
    content: BOM + rows.map((row) => line(row.map(quote))).join(''),
  };
}
