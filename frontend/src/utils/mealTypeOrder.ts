/**
 * Comparación del castellano con los números en orden natural y sin distinguir mayúsculas ni acentos:
 * la misma que usa el backend para ordenar el listado (`courseOrdering.ts`), para que un tipo recién añadido
 * quede en el sitio en que lo devolvería el servidor.
 */
const collator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

/**
 * Ordena los tipos de comida alfabéticamente por nombre según las reglas del castellano (la «ñ» tras la «n»,
 * las tildes junto a su vocal) y, a igualdad, por identificador. No modifica la lista original.
 */
export function sortMealTypes<T extends { id: string; name: string }>(
  mealTypes: readonly T[],
): T[] {
  return [...mealTypes].sort(
    (a, b) => collator.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}
