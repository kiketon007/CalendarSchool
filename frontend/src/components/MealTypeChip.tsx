import type { components } from '../api/generated/schema';
import { SUBJECT_COLOR_STYLES } from '../utils/subjectColors';

type SubjectColor = components['schemas']['SubjectColor'];

interface MealTypeChipProps {
  /** Identificador del elemento: la casilla del alumno lo usa en `aria-describedby`. */
  id: string;
  name: string;
  color: SubjectColor;
}

/**
 * El tipo de comida de un alumno (US-COMEDOR-9): su nombre sobre el fondo de su color en la paleta compartida
 * con las asignaturas, que ya cumple el contraste AA. **El color nunca es la única pista**: el nombre está
 * escrito. Un nombre largo se parte en lugar de desbordar la fila.
 */
export function MealTypeChip({ id, name, color }: MealTypeChipProps) {
  const { background, text, border } = SUBJECT_COLOR_STYLES[color];
  return (
    <span
      id={id}
      className="cs-meal-type-chip text-break"
      style={{ backgroundColor: background, color: text, borderColor: border }}
    >
      {name}
    </span>
  );
}
