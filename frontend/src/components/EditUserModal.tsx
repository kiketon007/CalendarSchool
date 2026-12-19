import { useCallback, useEffect, useRef, useState } from 'react';
import Alert from 'react-bootstrap/Alert';
import Button from 'react-bootstrap/Button';
import CloseButton from 'react-bootstrap/CloseButton';
import Form from 'react-bootstrap/Form';
import Modal from 'react-bootstrap/Modal';
import Spinner from 'react-bootstrap/Spinner';
import { useTranslation } from 'react-i18next';
import { coursesService, type Course } from '../services/coursesService';
import { usersService, type SchoolUser } from '../services/usersService';
import { useSession } from '../session/SessionProvider';
import { GeneratedLinkPanel } from './GeneratedLinkPanel';

interface EditUserModalProps {
  show: boolean;
  /** Usuario de la fila, tal como lo tiene la página; se conserva al cerrar para que el texto no cambie mientras se oculta. */
  user: SchoolUser | null;
  /** Cancelar, la «×», Escape o clic fuera (nunca envían nada), o el guardado terminado. */
  onClose: () => void;
  /** El servidor aceptó un cambio: el usuario tal como queda. La página sustituye la fila. */
  onUserUpdated: (user: SchoolUser) => void;
  /** Una petición respondió `404`: el usuario ya no existe. */
  onGone: () => void;
  /** Una petición respondió `403`: la página sigue el camino de siempre. */
  onForbidden: () => void;
}

type ClassesState =
  { status: 'loading' } | { status: 'loaded'; courses: Course[] } | { status: 'error' };

interface DialogProps extends Omit<EditUserModalProps, 'show' | 'user'> {
  user: SchoolUser;
  /** Avisa al `Modal` de si debe impedir el cierre (petición en curso o enlace a la vista). */
  onLockChange: (locked: boolean) => void;
}

/**
 * Contenido del modal. Solo está montado mientras está abierto, así que cada apertura empieza de cero:
 * pide las clases, parte del rol y la clase actuales del usuario y no arrastra avisos ni enlaces.
 */
function EditUserDialog({
  user,
  onClose,
  onUserUpdated,
  onGone,
  onForbidden,
  onLockChange,
}: DialogProps) {
  const { t } = useTranslation();
  const { authorizedFetch } = useSession();
  const [classes, setClasses] = useState<ClassesState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [role, setRole] = useState(user.role);
  const [classId, setClassId] = useState(user.defaultClass?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [classSaved, setClassSaved] = useState(false);
  const [resetUrl, setResetUrl] = useState<string | null>(null);
  // Guarda síncrona contra el doble clic (el estado no se actualiza entre dos clics del mismo ciclo).
  const busyRef = useRef(false);
  const mounted = useRef(false);
  // Intento ya pedido: en modo estricto el efecto se ejecuta dos veces, pero las clases se piden una.
  const requestedAttempt = useRef<number | undefined>(undefined);

  const locked = busy || resetUrl !== null;
  const userName = `${user.firstName} ${user.lastName}`;
  const currentClassId = user.defaultClass?.id ?? '';
  const dirty = role !== user.role || classId !== currentClassId;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    onLockChange(locked);
  }, [locked, onLockChange]);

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

  /** Ejecuta una petición del modal en exclusiva: un segundo clic mientras la primera sigue en curso se ignora. */
  async function exclusive(work: () => Promise<void>) {
    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setErrorKey(null);
    try {
      await work();
    } finally {
      busyRef.current = false;
      if (mounted.current) {
        setBusy(false);
      }
    }
  }

  /** Resultados que no se resuelven dentro del modal; `true` si ya se ha tratado el resultado. */
  function deliverToPage(status: string): boolean {
    if (status === 'notFound') {
      onGone();
      return true;
    }
    if (status === 'forbidden') {
      onForbidden();
      return true;
    }
    // Con la sesión perdida, `AuthenticatedLayout` ya lleva a /login.
    return status === 'unauthenticated';
  }

  /** Primero la clase y después el rol (quien se quita su propio rol ya no podría guardar la clase). */
  function save() {
    void exclusive(async () => {
      let current = user;
      if (classId !== currentClassId) {
        setClassSaved(false);
        const outcome = await usersService.setDefaultClass(
          authorizedFetch,
          user.id,
          classId === '' ? null : classId,
        );
        if (outcome.status === 'updated') {
          current = outcome.user;
          onUserUpdated(outcome.user);
          setClassSaved(true);
        } else if (outcome.status === 'classNotFound') {
          // La clase se borró con el modal abierto: se avisa, se vuelven a pedir las clases y no se envía el rol.
          setErrorKey('users.defaultClass.gone');
          setClassId('');
          reloadClasses();
          return;
        } else {
          if (!deliverToPage(outcome.status)) {
            setErrorKey('users.errors.defaultClassUnavailable');
          }
          return;
        }
      }
      if (role !== current.role) {
        const outcome = await usersService.changeRole(authorizedFetch, user.id, role);
        if (outcome.status === 'updated') {
          onUserUpdated(outcome.user);
        } else {
          if (!deliverToPage(outcome.status)) {
            setErrorKey(
              outcome.status === 'lastAdminRequired' || outcome.status === 'userNotActive'
                ? `users.errors.${outcome.status}`
                : 'users.errors.unavailable',
            );
          }
          return;
        }
      }
      onClose();
    });
  }

  function generateReset() {
    void exclusive(async () => {
      const outcome = await usersService.generatePasswordReset(authorizedFetch, user.id);
      if (outcome.status === 'created') {
        onUserUpdated({ ...user, passwordResetPending: true });
        setResetUrl(outcome.url);
      } else if (outcome.status === 'userNotActive') {
        setErrorKey('users.errors.passwordResetUserNotActive');
      } else if (!deliverToPage(outcome.status)) {
        setErrorKey('users.errors.passwordResetUnavailable');
      }
    });
  }

  function revokeReset() {
    void exclusive(async () => {
      const outcome = await usersService.revokePasswordReset(authorizedFetch, user.id);
      if (outcome.status === 'revoked') {
        onUserUpdated({ ...user, passwordResetPending: false });
        setResetUrl(null);
      } else if (!deliverToPage(outcome.status)) {
        setErrorKey('users.errors.passwordResetRevokeUnavailable');
      }
    });
  }

  const withClasses =
    classes.status === 'loaded'
      ? classes.courses.filter(({ classes: list }) => list.length > 0)
      : [];

  return (
    <>
      <Modal.Header>
        <Modal.Title as="h2" id="edit-user-title" className="h5">
          {t('users.edit.title', { name: userName, interpolation: { escapeValue: false } })}
        </Modal.Title>
        <CloseButton aria-label={t('users.edit.close')} disabled={locked} onClick={onClose} />
      </Modal.Header>
      <Modal.Body>
        {classSaved && (
          <p role="status" className="text-success-emphasis">
            {t('users.edit.classSaved')}
          </p>
        )}
        {errorKey !== null && (
          <Alert variant="danger" role="alert">
            {t(errorKey)}
          </Alert>
        )}

        <fieldset className="mb-3">
          <legend className="fs-6 fw-semibold">{t('users.edit.roleLegend')}</legend>
          {(['ADMIN', 'MEMBER'] as const).map((value) => (
            <Form.Check
              key={value}
              type="radio"
              name="edit-user-role"
              id={`edit-user-role-${value}`}
              label={t(value === 'ADMIN' ? 'users.edit.roleAdmin' : 'users.edit.roleMember')}
              checked={role === value}
              disabled={busy}
              onChange={() => {
                setRole(value);
              }}
            />
          ))}
        </fieldset>

        {classes.status === 'loading' && (
          <div role="status" className="d-flex align-items-center gap-2 mb-2">
            <Spinner animation="border" size="sm" aria-hidden="true" />
            <span>{t('users.defaultClass.loading')}</span>
          </div>
        )}
        {classes.status === 'error' && (
          <Alert variant="danger" role="alert">
            <p className="mb-2">{t('users.defaultClass.loadError')}</p>
            <Button variant="outline-danger" size="sm" onClick={reloadClasses}>
              {t('users.retry')}
            </Button>
          </Alert>
        )}
        <Form.Group controlId="edit-user-class" className="mb-3">
          <Form.Label>{t('users.defaultClass.label')}</Form.Label>
          <Form.Select
            value={classId}
            disabled={busy || classes.status !== 'loaded'}
            aria-describedby="edit-user-class-help"
            onChange={(event) => {
              setClassId(event.target.value);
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
          <Form.Text id="edit-user-class-help" muted>
            {t('users.edit.classHelp')}
          </Form.Text>
        </Form.Group>

        <div className="d-flex flex-wrap gap-2">
          <Button variant="outline-secondary" size="sm" disabled={busy} onClick={generateReset}>
            {t('users.passwordReset.action')}
          </Button>
          {user.passwordResetPending && (
            <Button variant="outline-secondary" size="sm" disabled={busy} onClick={revokeReset}>
              {t('users.passwordReset.revoke')}
            </Button>
          )}
        </div>

        {resetUrl !== null && (
          <div className="mt-3">
            <GeneratedLinkPanel
              url={resetUrl}
              idPrefix="password-reset"
              title={t('users.passwordReset.link.title', {
                name: userName,
                interpolation: { escapeValue: false },
              })}
              label={t('users.passwordReset.link.label')}
              warning={t('users.passwordReset.link.warning')}
              onDone={() => {
                setResetUrl(null);
              }}
            />
          </div>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={onClose} disabled={locked}>
          {t('users.edit.cancel')}
        </Button>
        <Button variant="primary" onClick={save} disabled={locked || !dirty}>
          {t('users.edit.save')}
        </Button>
      </Modal.Footer>
    </>
  );
}

/**
 * Modal «Editar» de un usuario (US-USERS-MODAL): rol, clase por defecto y restablecimiento de la
 * contraseña. «Guardar» envía solo lo que cambia, primero la clase y después el rol; «Restablecer» y
 * «Revocar» actúan al momento. Mientras hay una petición en curso o el enlace de restablecimiento está a la
 * vista, no se puede cerrar. Siempre está montado y se controla con `show`, para que el foco vuelva al botón
 * que lo abrió.
 */
export function EditUserModal({
  show,
  user,
  onClose,
  onUserUpdated,
  onGone,
  onForbidden,
}: EditUserModalProps) {
  const [locked, setLocked] = useState(false);

  return (
    <Modal
      show={show}
      onHide={() => {
        if (!locked) {
          onClose();
        }
      }}
      onExited={() => {
        setLocked(false);
      }}
      backdrop={locked ? 'static' : true}
      keyboard={!locked}
      centered
      aria-labelledby="edit-user-title"
    >
      {user !== null && (
        <EditUserDialog
          user={user}
          onClose={onClose}
          onUserUpdated={onUserUpdated}
          onGone={onGone}
          onForbidden={onForbidden}
          onLockChange={setLocked}
        />
      )}
    </Modal>
  );
}
