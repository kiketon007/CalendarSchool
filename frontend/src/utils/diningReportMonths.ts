import type { TFunction } from 'i18next';
import type { DiningReportDay } from '../services/diningReportsService';
import { monthOf } from './diningReportRanges';

/** Un mes con días de comedor del informe, con los totales de sus días. */
export interface DiningReportMonth {
  /** `AAAA-MM`. */
  key: string;
  /** Sus días de comedor, en el orden del informe (por fecha). */
  days: DiningReportDay[];
  attendees: number;
  /** El coste registrado: los días sin lista ya valen 0. */
  costCents: number;
  daysWithoutList: number;
  incompleteDays: number;
  pendingDays: number;
  /** Todos sus días están pendientes (un mes futuro). */
  allPending: boolean;
  /** Contiene el «hoy» del servidor. */
  current: boolean;
}

/**
 * Agrupa los días de comedor del informe por mes natural (US-COMEDOR-7), en el navegador y sin peticiones. Solo
 * salen los meses con algún día de comedor; como el informe ya está recortado al periodo, el primer y el último
 * mes cuentan solo los días del periodo. La suma de los meses es la de los totales del informe.
 */
export function groupDaysByMonth(
  days: readonly DiningReportDay[],
  today: string,
): DiningReportMonth[] {
  const months: DiningReportMonth[] = [];
  for (const day of days) {
    const key = monthOf(day.date);
    let month = months.at(-1);
    if (month?.key !== key) {
      month = {
        key,
        days: [],
        attendees: 0,
        costCents: 0,
        daysWithoutList: 0,
        incompleteDays: 0,
        pendingDays: 0,
        allPending: false,
        current: monthOf(today) === key,
      };
      months.push(month);
    }
    month.days.push(day);
    month.attendees += day.attendees;
    month.costCents += day.costCents;
    if (day.status === 'NO_LIST') {
      month.daysWithoutList += 1;
    } else if (day.status === 'INCOMPLETE') {
      month.incompleteDays += 1;
    } else if (day.status === 'PENDING') {
      month.pendingDays += 1;
    }
  }
  for (const month of months) {
    month.allPending = month.pendingDays === month.days.length;
  }
  return months;
}

/**
 * Los avisos de un mes, siempre como texto: «Pendiente» si todos sus días lo están; si no, los recuentos que no
 * son cero (sin lista, incompletos y pendientes) y «hasta hoy» en el mes en curso, o «Completo» si no hay
 * ninguno.
 */
export function monthNotes(month: DiningReportMonth, t: TFunction): string {
  if (month.allPending) {
    return t('dining.report.months.pending');
  }
  const notes: string[] = [];
  if (month.daysWithoutList > 0) {
    notes.push(t('dining.report.months.withoutList', { count: month.daysWithoutList }));
  }
  if (month.incompleteDays > 0) {
    notes.push(t('dining.report.months.incomplete', { count: month.incompleteDays }));
  }
  if (month.pendingDays > 0) {
    notes.push(t('dining.report.months.pendingDays', { count: month.pendingDays }));
  }
  if (month.current) {
    notes.push(t('dining.report.months.upToToday'));
  }
  return notes.length === 0 ? t('dining.report.months.complete') : notes.join(' · ');
}
