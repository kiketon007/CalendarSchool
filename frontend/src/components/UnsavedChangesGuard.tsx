import { useContext, useEffect } from 'react';
import Button from 'react-bootstrap/Button';
import Modal from 'react-bootstrap/Modal';
import { useTranslation } from 'react-i18next';
import { UNSAFE_DataRouterContext, useBlocker } from 'react-router';

const TITLE_ID = 'unsaved-changes-title';

/** Avisa al cerrar o recargar la pestaña mientras haya cambios sin guardar. */
function useBeforeUnloadWarning(when: boolean) {
  useEffect(() => {
    if (!when) {
      return undefined;
    }
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      // Los navegadores antiguos exigen un valor; el texto lo pone el navegador.
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
    };
  }, [when]);
}

/** Pide confirmación antes de salir a otra página de la aplicación (enlaces y «Atrás»). */
function NavigationBlocker({ when }: { when: boolean }) {
  const { t } = useTranslation();
  const blocker = useBlocker(when);
  const blocked = blocker.state === 'blocked';
  return (
    <Modal
      show={blocked}
      onHide={() => {
        if (blocked) {
          blocker.reset();
        }
      }}
      centered
      aria-labelledby={TITLE_ID}
    >
      <Modal.Header>
        <Modal.Title as="h2" id={TITLE_ID} className="h5">
          {t('dining.attendance.unsaved.title')}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <p className="mb-0">{t('dining.attendance.unsaved.body')}</p>
      </Modal.Body>
      <Modal.Footer>
        <Button
          variant="secondary"
          autoFocus
          onClick={() => {
            if (blocked) {
              blocker.reset();
            }
          }}
        >
          {t('dining.attendance.unsaved.stay')}
        </Button>
        <Button
          variant="danger"
          onClick={() => {
            if (blocked) {
              blocker.proceed();
            }
          }}
        >
          {t('dining.attendance.unsaved.leave')}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}

/**
 * Protege los cambios sin guardar de una página: mientras `when` sea cierto, recargar o cerrar la pestaña activa
 * el aviso del navegador y salir a otra página de la aplicación abre un diálogo con el foco inicial en
 * «Seguir en la lista», la opción segura. Sin cambios, o tras guardar, no avisa. El bloqueo de la navegación
 * necesita un router de datos (`createBrowserRouter`); sin él, como en los tests que montan la página con un
 * `MemoryRouter`, solo queda el aviso del navegador.
 */
export function UnsavedChangesGuard({ when }: { when: boolean }) {
  const hasDataRouter = useContext(UNSAFE_DataRouterContext) !== null;
  useBeforeUnloadWarning(when);
  return hasDataRouter ? <NavigationBlocker when={when} /> : null;
}
