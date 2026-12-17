import { useCallback, useEffect, useRef, useState } from 'react';
import Alert from 'react-bootstrap/Alert';
import Button from 'react-bootstrap/Button';
import Form from 'react-bootstrap/Form';
import Modal from 'react-bootstrap/Modal';
import Spinner from 'react-bootstrap/Spinner';
import { useTranslation } from 'react-i18next';
import { coursesService, type Course } from '../services/coursesService';
import { usersService, type SchoolUser } from '../services/usersService';
import { useSession } from '../session/SessionProvider';

/** Lo que la página decide al fallar el guardado: el resto de resultados se resuelven dentro del diálogo. */
export type DefaultClassFailure = 'notFound' | 'forbidden' | 'unauthenticated' | 'unavailable';

interface DefaultClassModalProps {
  show: boolean;
  /** Usuario al que se asigna la clase; se conserva al cerrar para que el texto no cambie mientras se oculta. */
  user: SchoolUser | null;
  /** Cancelar, Escape o clic fuera: ninguna envía nada. */
  onCancel: () => void;
  /** El servidor guardó la clase: el usuario tal como queda. */
  onUpdated: (user: SchoolUser) => void;
  onFailed: (failure: DefaultClassFailure) => void;
}

type ClassesState =
  { status: 'loading' } | { status: 'loaded'; courses: Course[] } | { status: 'error' };

interface DialogProps extends Omit<DefaultClassModalProps, 'show' | 'user'> {
  user: SchoolUser;
}

/**
 * Contenido del diálogo. Solo está montado mientras el diálogo está abierto, así que cada apertura empieza de
 * cero: pide las clases, parte de la clase actual del usuario y no arrastra ningún aviso anterior.
 */
function DefaultClassDialog({ user, onCancel, onUpdated, onFailed }: DialogProps) {
  const { t } = useTranslation();
  const { authorizedFetch } = useSession();
  const [classes, setClasses] = useState<ClassesState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [chosen, setChosen] = useState(user.defaultClass?.id ?? '');
  const [saving, setSaving] = useState(false);
  const [classGone, setClassGone] = useState(false);
  // Guarda síncrona contra el doble clic (el estado no se actualiza entre dos clics del mismo ciclo).
  const savingRef = useRef(false);
  const mounted = useRef(false);
  // Intento ya pedido: en modo estricto el efecto se ejecuta dos veces, pero las clases se piden una.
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
    void coursesService.list(authorizedFetch).then((outcome) => {
      if (!mounted.current) {
        return;
      }
      if (outcome.status === 'loaded') {
        setClasses({ status: 'loaded', courses: outcome.courses });
      } else if (outcome.status !== 'unauthenticated') {
        // Con la sesión perdida, `AuthenticatedLayout` ya lleva a /login.
        setClasses({ status: 'error' });
      }
    });
  }, [attempt, authorizedFetch]);

  const reloadClasses = useCallback(() => {
    setClasses({ status: 'loading' });
    setAttempt((current) => current + 1);
  }, []);

  async function save() {
    if (savingRef.current || classes.status !== 'loaded') {
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setClassGone(false);
    const outcome = await usersService.setDefaultClass(
      authorizedFetch,
      user.id,
      chosen === '' ? null : chosen,
    );
    savingRef.current = false;
    if (!mounted.current) {
      return;
    }
    setSaving(false);
    if (outcome.status === 'updated') {
      onUpdated(outcome.user);
    } else if (outcome.status === 'classNotFound') {
      // La clase se borró con el diálogo abierto: se avisa, se vuelven a pedir las clases y sigue abierto.
      setClassGone(true);
      setChosen('');
      reloadClasses();
    } else {
      onFailed(outcome.status);
    }
  }

  const withClasses =
    classes.status === 'loaded'
      ? classes.courses.filter(({ classes: list }) => list.length > 0)
      : [];

  return (
    <>
      <Modal.Header>
        <Modal.Title as="h2" id="default-class-title" className="h5">
          {t('users.defaultClass.title', { name: `${user.firstName} ${user.lastName}` })}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {classGone && (
          <Alert variant="danger" role="alert">
            {t('users.defaultClass.gone')}
          </Alert>
        )}

        {classes.status === 'loading' && (
          <div role="status" className="d-flex align-items-center gap-2">
            <Spinner animation="border" size="sm" aria-hidden="true" />
            <span>{t('users.defaultClass.loading')}</span>
          </div>
        )}

        {classes.status === 'error' && (
          <Alert variant="danger" role="alert" className="mb-0">
            <p className="mb-2">{t('users.defaultClass.loadError')}</p>
            <Button variant="outline-danger" size="sm" onClick={reloadClasses}>
              {t('users.retry')}
            </Button>
          </Alert>
        )}

        {classes.status === 'loaded' && withClasses.length === 0 && (
          <p className="mb-0">{t('users.defaultClass.noClasses')}</p>
        )}

        {classes.status === 'loaded' && withClasses.length > 0 && (
          <Form.Group controlId="default-class-select">
            <Form.Label>{t('users.defaultClass.label')}</Form.Label>
            <Form.Select
              value={chosen}
              disabled={saving}
              onChange={(event) => {
                setChosen(event.target.value);
              }}
            >
              <option value="">{t('users.defaultClass.none')}</option>
              {withClasses.map((course) => (
                <optgroup key={course.id} label={course.name}>
                  {course.classes.map((schoolClass) => (
                    <option key={schoolClass.id} value={schoolClass.id}>
                      {schoolClass.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Form.Select>
          </Form.Group>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={onCancel} disabled={saving}>
          {t('users.defaultClass.cancel')}
        </Button>
        <Button
          variant="primary"
          onClick={() => void save()}
          disabled={saving || classes.status !== 'loaded' || withClasses.length === 0}
        >
          {t('users.defaultClass.save')}
        </Button>
      </Modal.Footer>
    </>
  );
}

/**
 * Diálogo para asignar o quitar la clase por defecto de un usuario (US-COMEDOR-8): un desplegable con las
 * clases agrupadas por curso y «Sin clase por defecto». Siempre está montado y se controla con `show`, para
 * que el foco vuelva al botón que lo abrió al cerrarse. Cancelar no envía nada; guardar deshabilita los botones
 * y envía una sola petición. Un `404`, un `403` o un fallo los resuelve la página (`onFailed`); una clase que ya
 * no existe se avisa aquí y el diálogo sigue abierto con las clases recargadas.
 */
export function DefaultClassModal({
  show,
  user,
  onCancel,
  onUpdated,
  onFailed,
}: DefaultClassModalProps) {
  return (
    <Modal show={show} onHide={onCancel} centered aria-labelledby="default-class-title">
      {user !== null && (
        <DefaultClassDialog
          user={user}
          onCancel={onCancel}
          onUpdated={onUpdated}
          onFailed={onFailed}
        />
      )}
    </Modal>
  );
}
