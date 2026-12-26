/** Lee el nombre de un colegio por su identificador (la exportación del comedor titula así su hoja). */
export interface SchoolNameReader {
  /** El nombre del colegio, o `null` si no existe. */
  nameOf(schoolId: string): Promise<string | null>;
}
