import { useRef, useState } from 'react';
import Alert from 'react-bootstrap/Alert';
import Button from 'react-bootstrap/Button';
import CloseButton from 'react-bootstrap/CloseButton';
import Modal from 'react-bootstrap/Modal';
import { useTranslation } from 'react-i18next';
import { mealTypesService, type MealType, type MealTypeColor } from '../services/mealTypesService';
import { useSession } from '../session/SessionProvider';
import { mealTypeColorOptionId } from '../utils/mealTypeColors';
import { MealTypeColorFieldset } from './MealTypeColorFieldset';

const TITLE_ID = 'meal-type-color-title';

interface MealTypeColorModalProps {
  show: boolean;
  /** Tipo de la fila, tal como lo tiene la página; se conserva al cerrar para que el texto no cambie mientras se oculta. */
  mealType: MealType | null;
  /** Todos los tipos del colegio, para saber qué colores usa cada uno. */
  mealTypes: readonly MealType[];
  /** Cancelar, la «×», Escape o clic fuera (nunca envían nada), o «Guardar» sin haber elegido otro color. */
  onClose: () => void;
  /** El servidor aceptó el cambio: el tipo tal como queda. La página sustituye la fila y cierra el modal. */
  onChanged: (mealType: MealType) => void;
  /** Lo que muestra el modal puede estar desfasado (`409` o `404`): la página vuelve a pedir la lista. */
  onStale: () => void;
  /** Una petición respondió `403`: la página sigue el camino de siempre. */
  onForbidden: () => void;
}

interface DialogProps extends Omit<MealTypeColorModalProps, 'show' | 'mealType'> {
  mealType: MealType;
  /** Avisa al `Modal` de si debe impedir el cierre (petición en curso). */
  onLockChange: (locked: boolean) => void;
}

/**
 * Contenido del modal. Solo está montado mientras está abierto, así que cada apertura empieza de cero: parte
 * del color actual del tipo y no arrastra errores de la vez anterior.
 */
function MealTypeColorDialog({
  mealType,
  mealTypes,
  onClose,
  onChanged,
  onStale,
  onForbidden,
  onLockChange,
}: DialogProps) {
  const { t } = useTranslation();
  const { authorizedFetch } = useSession();
  const [color, setColor] = useState<MealTypeColor>(mealType.color);
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [gone, setGone] = useState(false);
  // Guarda síncrona contra el doble clic (el estado no se actualiza entre dos clics del mismo ciclo).
  const busyRef = useRef(false);

  function setSaving(saving: boolean) {
    busyRef.current = saving;
    setBusy(saving);
    onLockChange(saving);
  }

  async function save() {
    if (busyRef.current) {
      return;
    }
    if (color === mealType.color) {
      onClose();
      return;
    }
    setErrorKey(null);
    setSaving(true);
    const outcome = await mealTypesService.changeColor(authorizedFetch, mealType.id, color);
    setSaving(false);

    switch (outcome.status) {
      case 'changed':
        onChanged(outcome.mealType);
        break;
      case 'colorInUse':
        // Otro administrador se quedó con el color: se vuelve al del tipo y la lista se actualiza.
        setErrorKey('mealTypes.color.errors.inUse');
        setColor(mealType.color);
        onStale();
        break;
      case 'notFound':
        setErrorKey('mealTypes.color.errors.notFound');
        setGone(true);
        onStale();
        break;
      case 'forbidden':
        onForbidden();
        break;
      case 'unauthenticated':
        // `AuthenticatedLayout` ya lleva a /login al quedar la sesión sin validez.
        break;
      case 'validationError':
      case 'unavailable':
        setErrorKey('mealTypes.color.errors.unavailable');
        break;
    }
  }

  return (
    <>
      <Modal.Header>
        <Modal.Title as="h2" id={TITLE_ID} className="h5 text-break">
          {t('mealTypes.color.title', {
            name: mealType.name,
            interpolation: { escapeValue: false },
          })}
        </Modal.Title>
        <CloseButton aria-label={t('mealTypes.color.close')} disabled={busy} onClick={onClose} />
      </Modal.Header>
      <Modal.Body>
        {errorKey !== null && (
          <Alert variant="danger" role="alert">
            {t(errorKey)}
          </Alert>
        )}
        <MealTypeColorFieldset
          mealType={mealType}
          mealTypes={mealTypes}
          value={color}
          disabled={busy || gone}
          onChange={setColor}
        />
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" className="cs-form-action" onClick={onClose} disabled={busy}>
          {t('mealTypes.color.cancel')}
        </Button>
        <Button
          variant="primary"
          className="cs-form-action"
          onClick={() => void save()}
          disabled={busy || gone}
        >
          {busy ? t('mealTypes.color.saving') : t('mealTypes.color.save')}
        </Button>
      </Modal.Footer>
    </>
  );
}

/**
 * Modal «Cambiar color» de un tipo de comida (US-CONFIG-MEALS_b): los 12 colores de la paleta, con los que usa
 * otro tipo deshabilitados. «Guardar» envía solo el color elegido (y no envía nada si es el que ya tiene);
 * mientras hay una petición en curso no se puede cerrar. Un `409` o un `404` avisan y piden a la página que
 * vuelva a leer la lista, para que el modal, que sigue abierto, muestre los colores en uso actuales. Siempre
 * está montado y se controla con `show`, para que el foco vuelva al botón que lo abrió.
 */
export function MealTypeColorModal({
  show,
  mealType,
  mealTypes,
  onClose,
  onChanged,
  onStale,
  onForbidden,
}: MealTypeColorModalProps) {
  const [locked, setLocked] = useState(false);

  return (
    <Modal
      show={show}
      onHide={() => {
        if (!locked) {
          onClose();
        }
      }}
      onEntered={() => {
        // Con el modal ya a la vista, el foco va a la opción elegida y no al cuadro del diálogo.
        if (mealType) {
          document.getElementById(mealTypeColorOptionId(mealType.color))?.focus();
        }
      }}
      onExited={() => {
        setLocked(false);
      }}
      backdrop={locked ? 'static' : true}
      keyboard={!locked}
      centered
      aria-labelledby={TITLE_ID}
    >
      {mealType !== null && (
        <MealTypeColorDialog
          mealType={mealType}
          mealTypes={mealTypes}
          onClose={onClose}
          onChanged={onChanged}
          onStale={onStale}
          onForbidden={onForbidden}
          onLockChange={setLocked}
        />
      )}
    </Modal>
  );
}
