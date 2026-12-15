/** Precio máximo por persona y día, en céntimos (99,99 €). */
export const MAX_PRICE_CENTS = 9999;

const EUROS = /^(\d{1,2})(?:[.,](\d{1,2}))?$/u;

/**
 * Lee un importe escrito en euros con coma o punto decimal y hasta 2 decimales («6,5» → 650, «6.50» → 650,
 * «0» → 0) y lo devuelve en céntimos. Devuelve `null` si no es un importe de 0 a 99,99 (vacío, texto,
 * negativo, más de 2 decimales, separadores de miles...).
 */
export function parseEuros(text: string): number | null {
  const match = EUROS.exec(text.trim());
  if (!match) {
    return null;
  }
  const decimals = (match[2] ?? '').padEnd(2, '0');
  return Number(match[1]) * 100 + Number(decimals);
}

/** Céntimos en euros con 2 decimales y el formato del idioma («6,50 €» en `es`, «€6.50» en `en`). */
export function formatEuros(cents: number, locale: string): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }).format(cents / 100);
}

/** Céntimos como el texto que se edita en un campo: con coma o punto según el idioma y siempre 2 decimales. */
export function editableEuros(cents: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}
