/** Curso con sus clases, solo lo que necesita la elección de la clase por defecto. */
interface CourseWithClasses {
  readonly classes: readonly { readonly id: string }[];
}

/**
 * Clase que `/comedor` muestra elegida al cargar (US-COMEDOR-8): la clase por defecto del usuario de la sesión
 * solo si está entre las clases cargadas; si no tiene o ya no existe (se borró con la sesión abierta), vacío,
 * que es «Elige una clase».
 */
export function initialClassId(
  courses: readonly CourseWithClasses[],
  defaultClassId: string | null,
): string {
  if (defaultClassId === null) {
    return '';
  }
  const loaded = courses.some(({ classes }) => classes.some(({ id }) => id === defaultClassId));
  return loaded ? defaultClassId : '';
}

/** «Curso · clase», el formato del informe del comedor («1º Primaria · A»). */
export function classLabel({ courseName, name }: { courseName: string; name: string }): string {
  return `${courseName} · ${name}`;
}
