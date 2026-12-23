import type { components } from '../api/generated/schema';
import { escapeHtml } from './scheduleExport';
import { SUBJECT_COLOR_STYLES } from './subjectColors';

type StudentMealType = components['schemas']['StudentMealType'];

/**
 * El chip de un tipo de comida en un documento HTML exportado (US-COMEDOR-11 y US-COMEDOR-12): su nombre escrito,
 * escapado, sobre el fondo, el texto y el borde de su color, en línea para que el documento siga siendo autónomo.
 * La clase `.meal-type` está en `HTML_STYLES` (`diningReportExport`), que fija también el color exacto al imprimir.
 */
export function mealTypeChipHtml(mealType: StudentMealType): string {
  const { background, text, border } = SUBJECT_COLOR_STYLES[mealType.color];
  return `<span class="meal-type" style="background-color: ${background}; color: ${text}; border-color: ${border};">${escapeHtml(mealType.name)}</span>`;
}
