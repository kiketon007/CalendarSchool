import { useEffect, useRef, useState, type FormEvent } from 'react';
import Alert from 'react-bootstrap/Alert';
import Button from 'react-bootstrap/Button';
import Form from 'react-bootstrap/Form';
import Spinner from 'react-bootstrap/Spinner';
import { useTranslation } from 'react-i18next';
import {
  MEAL_TYPE_LIMIT,
  mealTypesService,
  type MealType,
  type MealTypeColor,
} from '../services/mealTypesService';
import { useSession } from '../session/SessionProvider';
import { sortMealTypes } from '../utils/mealTypeOrder';
import {
  cleanMealTypeName,
  mealTypeNameErrorFromServer,
  validateMealTypeName,
  type FieldErrorCode,
} from '../validation/mealTypeValidation';
import { ListSection } from './ListSection';
import { MealTypeColorModal } from './MealTypeColorModal';
import { SubjectColorSwatch } from './SubjectColorSwatch';

type ListState =
  { status: 'loading' } | { status: 'loaded'; mealTypes: MealType[] } | { status: 'error' };

/** Error del campo «Nombre»: un motivo del contrato o el duplicado, que solo conoce el servidor. */
type NameError = FieldErrorCode | 'alreadyExists';

const TITLE_ID = 'meal-types-title';
const NAME_ID = 'meal-type-name';
const NAME_ERROR_ID = 'meal-type-name-error';
const LIMIT_ID = 'meal-type-limit';

interface MealTypesSectionProps {
  /** El servidor respondió `403`: el rol cambió con la página abierta. Quien monta la sección decide cómo salir. */
  onForbidden: () => void;
}

/**
 * Tipos de comida del colegio (US-CONFIG-MEALS), solo para administradores: el listado (ordenado por el
 * servidor con las reglas del castellano) y el formulario para dar de alta uno. Pide la lista una sola vez
 * y, tras un alta, inserta el tipo devuelto en su sitio sin volver a pedirla, vacía el campo y le devuelve
 * el foco para encadenar altas. No edita el nombre ni borra. Cada fila muestra el color del tipo
 * (US-CONFIG-MEALS_b) con su nombre escrito y un botón «Cambiar color» que abre un modal; el color es único
 * en el colegio, así que con 12 tipos el formulario de alta se deshabilita. Un fallo de la lista o del alta se
 * avisa aquí, sin afectar a la página que la monta.
 */
export function MealTypesSection({ onForbidden }: MealTypesSectionProps) {
  const { t } = useTranslation();
  const { authorizedFetch } = useSession();
  const [list, setList] = useState<ListState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<NameError | null>(null);
  const [createFailed, setCreateFailed] = useState(false);
  const [addedName, setAddedName] = useState<string | null>(null);
  const [limitAlert, setLimitAlert] = useState(false);
  // Tipo cuyo color se cambia y si el modal está a la vista (el tipo se conserva al cerrar, mientras se oculta).
  const [colorTarget, setColorTarget] = useState<MealType | null>(null);
  const [colorOpen, setColorOpen] = useState(false);
  const [colorChange, setColorChange] = useState<{ name: string; color: MealTypeColor } | null>(
    null,
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);
  // Guarda síncrona contra el doble envío (el estado no se actualiza entre dos pulsaciones del mismo ciclo);
  // el estado solo deshabilita el botón.
  const isSubmittingRef = useRef(false);
  // Para no actualizar nada tras desmontar (la respuesta puede llegar con la sección ya cerrada).
  const mounted = useRef(false);
  // Intento ya pedido: en modo estricto el efecto se ejecuta dos veces, pero la lista se pide una.
  const requestedAttempt = useRef<number | undefined>(undefined);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (requestedAttempt.current === attempt) {
      return;
    }
    requestedAttempt.current = attempt;
    void mealTypesService.list(authorizedFetch).then((outcome) => {
      if (!mounted.current) {
        return;
      }
      switch (outcome.status) {
        case 'loaded':
          setList({ status: 'loaded', mealTypes: sortMealTypes(outcome.mealTypes) });
          break;
        case 'forbidden':
          onForbidden();
          break;
        case 'unauthenticated':
          // `AuthenticatedLayout` ya lleva a /login al quedar la sesión sin validez.
          break;
        case 'unavailable':
          setList({ status: 'error' });
          break;
      }
    });
  }, [attempt, authorizedFetch, onForbidden]);

  /**
   * Vuelve a leer la lista sin pasar por «Cargando»: se usa con el modal abierto, cuando lo que muestra puede
   * estar desfasado. Si falla, se deja lo que había; el siguiente intento de guardar lo avisará.
   */
  function refreshList() {
    void mealTypesService.list(authorizedFetch).then((outcome) => {
      if (!mounted.current) {
        return;
      }
      if (outcome.status === 'loaded') {
        setList({ status: 'loaded', mealTypes: sortMealTypes(outcome.mealTypes) });
      } else if (outcome.status === 'forbidden') {
        onForbidden();
      }
    });
  }

  function onColorChanged(changed: MealType) {
    setList((current) =>
      current.status === 'loaded'
        ? {
            status: 'loaded',
            mealTypes: sortMealTypes(
              current.mealTypes.map((mealType) =>
                mealType.id === changed.id ? changed : mealType,
              ),
            ),
          }
        : current,
    );
    setAddedName(null);
    setColorChange({ name: changed.name, color: changed.color });
    setColorOpen(false);
  }

  function retry() {
    setList({ status: 'loading' });
    setAttempt((current) => current + 1);
  }

  function failOnName(error: NameError) {
    setNameError(error);
    nameInput.current?.focus();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (isSubmittingRef.current) {
      return;
    }
    setAddedName(null);
    setColorChange(null);
    setLimitAlert(false);
    setCreateFailed(false);

    const invalid = validateMealTypeName(name);
    if (invalid) {
      failOnName(invalid);
      return;
    }
    setNameError(null);

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    const outcome = await mealTypesService.create(authorizedFetch, cleanMealTypeName(name));
    isSubmittingRef.current = false;
    if (!mounted.current) {
      return;
    }
    setIsSubmitting(false);

    switch (outcome.status) {
      case 'created':
        // El tipo devuelto va en su sitio según el orden del servidor, sin volver a pedir la lista.
        setList((current) =>
          current.status === 'loaded'
            ? {
                status: 'loaded',
                mealTypes: sortMealTypes([...current.mealTypes, outcome.mealType]),
              }
            : current,
        );
        setName('');
        setColorChange(null);
        setAddedName(outcome.mealType.name);
        nameInput.current?.focus();
        break;
      case 'validationError':
        // Lo que lleva el contrato solo puede ser el nombre; cualquier otro caso es un fallo general.
        {
          const code = mealTypeNameErrorFromServer(outcome.details);
          if (code) {
            failOnName(code);
          } else {
            setCreateFailed(true);
          }
        }
        break;
      case 'alreadyExists':
        failOnName('alreadyExists');
        break;
      case 'limitReached':
        // Otro administrador completó los 12 con la página abierta: se avisa y se vuelve a leer la lista, que
        // deja el formulario deshabilitado. Lo escrito se conserva.
        setLimitAlert(true);
        refreshList();
        break;
      case 'forbidden':
        onForbidden();
        break;
      case 'unauthenticated':
        break;
      case 'unavailable':
        setCreateFailed(true);
        break;
    }
  }

  const mealTypes = list.status === 'loaded' ? list.mealTypes : [];
  const atLimit = mealTypes.length >= MEAL_TYPE_LIMIT;

  return (
    <ListSection
      title={t('mealTypes.title')}
      titleId={TITLE_ID}
      count={mealTypes.length > 0 ? t('mealTypes.count', { count: mealTypes.length }) : undefined}
    >
      <Form noValidate onSubmit={(event) => void submit(event)} className="mb-3">
        <Form.Group controlId={NAME_ID}>
          <Form.Label>{t('mealTypes.form.name')}</Form.Label>
          <div className="d-flex flex-wrap align-items-start gap-2">
            <div className="flex-grow-1">
              <Form.Control
                ref={nameInput}
                type="text"
                autoComplete="off"
                value={name}
                disabled={atLimit}
                isInvalid={nameError !== null}
                aria-invalid={nameError !== null}
                aria-describedby={
                  [nameError ? NAME_ERROR_ID : null, atLimit || limitAlert ? LIMIT_ID : null]
                    .filter(Boolean)
                    .join(' ') || undefined
                }
                onChange={(event) => {
                  setName(event.target.value);
                }}
              />
              {nameError && (
                <Form.Control.Feedback type="invalid" id={NAME_ERROR_ID} className="d-block">
                  {t(`mealTypes.errors.${nameError}`)}
                </Form.Control.Feedback>
              )}
            </div>
            <Button type="submit" disabled={isSubmitting || atLimit} className="cs-form-action">
              {isSubmitting ? t('mealTypes.form.adding') : t('mealTypes.form.add')}
            </Button>
          </div>
          {(atLimit || limitAlert) && (
            <Form.Text id={LIMIT_ID} role={limitAlert ? 'alert' : undefined} className="d-block">
              {t('mealTypes.limitReached', { count: MEAL_TYPE_LIMIT })}
            </Form.Text>
          )}
        </Form.Group>
      </Form>

      {createFailed && (
        <Alert variant="danger" role="alert">
          {t('mealTypes.errors.createUnavailable')}
        </Alert>
      )}

      {addedName !== null && (
        <p role="status" className="text-success-emphasis text-break">
          {t('mealTypes.added', { name: addedName })}
        </p>
      )}

      {colorChange !== null && (
        <p role="status" className="text-success-emphasis text-break">
          {t('mealTypes.color.changed', {
            name: colorChange.name,
            color: t(`subjects.colors.${colorChange.color}`),
            interpolation: { escapeValue: false },
          })}
        </p>
      )}

      {list.status === 'loading' && (
        <div role="status" className="d-flex align-items-center gap-2">
          <Spinner animation="border" size="sm" aria-hidden="true" />
          <span>{t('mealTypes.loading')}</span>
        </div>
      )}

      {list.status === 'error' && (
        <Alert variant="danger" role="alert" className="d-flex align-items-center gap-3">
          <span className="me-auto">{t('mealTypes.loadError')}</span>
          <Button variant="outline-danger" size="sm" onClick={retry}>
            {t('mealTypes.retry')}
          </Button>
        </Alert>
      )}

      {list.status === 'loaded' && mealTypes.length === 0 && <p>{t('mealTypes.empty')}</p>}

      {mealTypes.length > 0 && (
        <ul aria-labelledby={TITLE_ID} className="list-unstyled mb-0">
          {mealTypes.map((mealType) => (
            <li
              key={mealType.id}
              className="cs-list-item d-flex flex-wrap align-items-center gap-2 gap-sm-3"
            >
              <span className="text-break me-auto" data-testid="meal-type-name">
                {mealType.name}
              </span>
              <span className="d-inline-flex align-items-center gap-2">
                <SubjectColorSwatch color={mealType.color} decorative />
                <span>{t(`subjects.colors.${mealType.color}`)}</span>
              </span>
              <Button
                variant="outline-secondary"
                size="sm"
                className="cs-form-action"
                aria-label={t('mealTypes.color.changeFor', {
                  name: mealType.name,
                  interpolation: { escapeValue: false },
                })}
                onClick={() => {
                  setColorTarget(mealType);
                  setColorOpen(true);
                }}
              >
                {t('mealTypes.color.change')}
              </Button>
            </li>
          ))}
        </ul>
      )}

      <MealTypeColorModal
        show={colorOpen}
        mealType={colorTarget}
        mealTypes={mealTypes}
        onClose={() => {
          setColorOpen(false);
        }}
        onChanged={onColorChanged}
        onStale={refreshList}
        onForbidden={onForbidden}
      />
    </ListSection>
  );
}
