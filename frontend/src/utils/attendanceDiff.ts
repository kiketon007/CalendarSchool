import type {
  DiningAttendance,
  SaveDiningAttendanceInput,
} from '../services/diningAttendanceService';

/** Lo que la persona ha hecho con el panel desde que se cargó. */
export interface AttendanceEdits {
  /** El estado de cada alumno mostrado o añadido: `true` si consta como asistente. */
  marks: Readonly<Record<string, boolean>>;
  /** Alumnos de `addableStudents` que se han añadido a la lista, en el orden en que se añadieron. */
  additions: readonly string[];
  /** Alumnos «añadidos» ya guardados que se quitan de la lista. */
  removals: readonly string[];
  /**
   * El tipo de comida que se asigna a la ficha de cada alumno añadido en esta sesión que lo cambia
   * (US-COMEDOR-19): solo los que difieren del que ya tienen.
   */
  mealTypes?: Readonly<Record<string, string>>;
}

/**
 * El cuerpo del `PUT`: solo los alumnos que han cambiado respecto a lo cargado (así, dos personas que pasan
 * lista a la vez no se pisan), los que se añaden (con su marca y, si se ha cambiado o asignado, su tipo de
 * comida) y los «añadidos» guardados que se quitan. Un alumno añadido y quitado antes de guardar no genera nada.
 */
export function attendanceDiff(
  loaded: Pick<DiningAttendance, 'students'>,
  { marks, additions, removals, mealTypes = {} }: AttendanceEdits,
): Required<SaveDiningAttendanceInput> {
  const removed = new Set(removals);
  const changes: { studentId: string; attended: boolean; mealTypeId?: string }[] = [];
  for (const student of loaded.students) {
    if (removed.has(student.id)) {
      continue;
    }
    const attended = marks[student.id] ?? student.attended;
    if (attended !== student.attended) {
      changes.push({ studentId: student.id, attended });
    }
  }
  for (const id of additions) {
    const mealTypeId = mealTypes[id];
    changes.push({
      studentId: id,
      attended: marks[id] ?? true,
      ...(mealTypeId !== undefined && { mealTypeId }),
    });
  }
  const loadedAdded = new Set(loaded.students.filter(({ added }) => added).map(({ id }) => id));
  return { changes, removals: removals.filter((id) => loadedAdded.has(id)) };
}

/** Hay algo que guardar respecto a lo cargado. */
export function hasAttendanceChanges(
  loaded: Pick<DiningAttendance, 'students'>,
  edits: AttendanceEdits,
): boolean {
  const { changes, removals } = attendanceDiff(loaded, edits);
  return changes.length > 0 || removals.length > 0;
}
