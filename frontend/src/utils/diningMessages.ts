import type { TFunction } from 'i18next';

/** Los campos de los formularios del comedor que muestran un error propio. */
export type DiningField = 'name' | 'startDate' | 'endDate' | 'price' | 'from' | 'to';

/**
 * El mensaje de un error de campo: `dining.fieldErrors.<campo>.<código>` y, si el servidor devuelve una pareja
 * que no tiene texto propio, un aviso genérico («Revisa este campo»).
 */
export function diningFieldMessage(t: TFunction, field: DiningField, code: string): string {
  return t(`dining.fieldErrors.${field}.${code}`, {
    defaultValue: t('dining.fieldErrors.invalid'),
  });
}
