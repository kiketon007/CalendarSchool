import Alert from 'react-bootstrap/Alert';
import Button from 'react-bootstrap/Button';
import Form from 'react-bootstrap/Form';
import { useTranslation } from 'react-i18next';
import type { MealType } from '../services/mealTypesService';

/**
 * Qué se le ofrece al alumno que se acaba de añadir a la lista (US-COMEDOR-19):
 * - `ask`: tiene el tipo predeterminado del colegio y se le pregunta si se quiere cambiar;
 * - `choose`: el desplegable para elegir su tipo (porque no tenía ninguno o porque se pulsó «Cambiar»);
 * - `error`: no se pudieron cargar los tipos de comida.
 */
export type AddedStudentMealTypeStep = 'ask' | 'choose' | 'error';

interface AddedStudentMealTypeProps {
  /** Identificador del alumno: da los de los controles. */
  studentId: string;
  /** «Nombre Apellidos», como en su casilla. */
  name: string;
  step: AddedStudentMealTypeStep;
  /** El nombre del tipo predeterminado que tiene el alumno (solo en `ask`). */
  typeName?: string;
  /** Los tipos de comida del colegio, en el orden del servidor (solo en `choose`). */
  options?: readonly MealType[];
  /** El tipo elegido en el desplegable; vacío es «Sin tipo de comida» (solo en `choose`). */
  selected?: string;
  /** Si el desplegable ofrece «Sin tipo de comida»: sí cuando el alumno no tenía tipo, no al cambiar el predeterminado. */
  allowNone?: boolean;
  onChange: () => void;
  onKeep: () => void;
  onSelect: (mealTypeId: string) => void;
  onRetry: () => void;
}

/**
 * La pregunta o el desplegable del tipo de comida de un alumno recién añadido a la lista (US-COMEDOR-19), dentro
 * de su fila. Es presentacional: la página decide el paso y guarda lo que se elige. Los botones y el desplegable
 * miden al menos 44 px y llevan el nombre del alumno en su nombre accesible; la pregunta se anuncia con
 * `role="status"`.
 */
export function AddedStudentMealType({
  studentId,
  name,
  step,
  typeName = '',
  options = [],
  selected = '',
  allowNone = true,
  onChange,
  onKeep,
  onSelect,
  onRetry,
}: AddedStudentMealTypeProps) {
  const { t } = useTranslation();
  const escape = { interpolation: { escapeValue: false } };

  if (step === 'ask') {
    return (
      <div role="status" className="w-100 d-flex flex-wrap align-items-center gap-2">
        <span className="text-break me-auto">
          {t('dining.attendance.panel.mealType.ask', { name, type: typeName, ...escape })}
        </span>
        <Button
          variant="outline-primary"
          size="sm"
          className="cs-form-action"
          aria-label={t('dining.attendance.panel.mealType.changeFor', { name, ...escape })}
          onClick={onChange}
        >
          {t('dining.attendance.panel.mealType.change')}
        </Button>
        <Button
          variant="outline-secondary"
          size="sm"
          className="cs-form-action"
          aria-label={t('dining.attendance.panel.mealType.keepFor', { name, ...escape })}
          onClick={onKeep}
        >
          {t('dining.attendance.panel.mealType.keep')}
        </Button>
      </div>
    );
  }

  if (step === 'error') {
    return (
      <Alert
        variant="danger"
        role="alert"
        className="w-100 d-flex flex-wrap align-items-center gap-2 mb-0 py-2"
      >
        <span className="me-auto">{t('dining.attendance.panel.mealType.loadError')}</span>
        <Button variant="outline-danger" size="sm" className="cs-form-action" onClick={onRetry}>
          {t('dining.attendance.panel.mealType.retry')}
        </Button>
      </Alert>
    );
  }

  return (
    <Form.Group controlId={`attendance-${studentId}-meal-type-select`} className="w-100">
      <Form.Label className="mb-1 text-break">
        {t('dining.attendance.panel.mealType.selectLabel', { name, ...escape })}
      </Form.Label>
      <Form.Select
        className="cs-form-action"
        value={selected}
        onChange={(event) => {
          onSelect(event.target.value);
        }}
      >
        {allowNone && <option value="">{t('dining.attendance.panel.mealType.none')}</option>}
        {options.map((mealType) => (
          <option key={mealType.id} value={mealType.id}>
            {mealType.name}
          </option>
        ))}
      </Form.Select>
    </Form.Group>
  );
}
