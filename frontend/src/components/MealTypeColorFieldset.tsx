import Form from 'react-bootstrap/Form';
import { useTranslation } from 'react-i18next';
import type { MealType, MealTypeColor } from '../services/mealTypesService';
import { mealTypeColorOptionId } from '../utils/mealTypeColors';
import { SUBJECT_COLORS } from '../utils/subjectOptions';
import { SubjectColorSwatch } from './SubjectColorSwatch';

interface MealTypeColorFieldsetProps {
  /** El tipo cuyo color se elige: el suyo siempre se puede elegir, los demás solo si no los usa otro tipo. */
  mealType: MealType;
  /** Todos los tipos del colegio, para saber qué colores están en uso. */
  mealTypes: readonly MealType[];
  value: MealTypeColor;
  onChange: (color: MealTypeColor) => void;
  /** Mientras se guarda: ninguna opción cambia. */
  disabled?: boolean;
}

/**
 * Selector del color de un tipo de comida (US-CONFIG-MEALS_b): los 12 colores de la paleta, cada uno con su
 * muestra y su nombre escrito (el color nunca es la única pista). A diferencia de las asignaturas, el color de
 * un tipo de comida es único en el colegio: los que ya usa otro tipo salen deshabilitados con «En uso: {tipo}»
 * enlazado a su opción, y si no queda ninguno libre se dice. Es un grupo de botones de radio (`fieldset` y
 * `legend`), como el de color de `SubjectForm`, que no se toca.
 */
export function MealTypeColorFieldset({
  mealType,
  mealTypes,
  value,
  onChange,
  disabled = false,
}: MealTypeColorFieldsetProps) {
  const { t } = useTranslation();
  // Quién usa cada color, sin contar al propio tipo.
  const usedBy = new Map<MealTypeColor, string>(
    mealTypes.filter(({ id }) => id !== mealType.id).map(({ color, name }) => [color, name]),
  );
  const noneFree = SUBJECT_COLORS.every((color) => color === mealType.color || usedBy.has(color));

  return (
    <fieldset className="mb-0">
      <legend className="fs-6 fw-semibold">{t('mealTypes.color.legend')}</legend>
      {noneFree && <p className="text-secondary">{t('mealTypes.color.noneFree')}</p>}
      <div className="cs-color-options">
        {SUBJECT_COLORS.map((color) => {
          const id = mealTypeColorOptionId(color);
          const owner = usedBy.get(color);
          return (
            <div key={color} className="cs-color-option">
              <Form.Check
                type="radio"
                name="meal-type-color"
                id={id}
                checked={value === color}
                disabled={disabled || owner !== undefined}
                aria-describedby={owner === undefined ? undefined : `${id}-owner`}
                onChange={() => {
                  onChange(color);
                }}
                label={
                  <span className="d-inline-flex align-items-center gap-2">
                    <SubjectColorSwatch color={color} decorative />
                    {t(`subjects.colors.${color}`)}
                  </span>
                }
              />
              {owner !== undefined && (
                <span id={`${id}-owner`} className="form-text text-break">
                  {t('mealTypes.color.inUse', {
                    name: owner,
                    interpolation: { escapeValue: false },
                  })}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
