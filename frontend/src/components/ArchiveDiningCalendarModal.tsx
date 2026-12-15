import { useEffect, useRef, useState } from 'react';
import Alert from 'react-bootstrap/Alert';
import Button from 'react-bootstrap/Button';
import Modal from 'react-bootstrap/Modal';
import { useTranslation } from 'react-i18next';
import { diningCalendarsService, type DiningCalendar } from '../services/diningCalendarsService';
import { useSession } from '../session/SessionProvider';

const TITLE_ID = 'archive-dining-title';

/** El calendario que se va a archivar: lo que ya tiene la página, sin pedir nada al abrir el diálogo. */
export interface DiningCalendarToArchive {
  id: string;
  name: string;
}

interface ArchiveDiningCalendarModalProps {
  /** El calendario a archivar; con `null` el diálogo está cerrado. */
  calendar: DiningCalendarToArchive | null;
  /** Archivado: el calendario tal como lo dejó el servidor. */
  onArchived: (calendar: DiningCalendar) => void;
  /** El calendario ya estaba archivado (`409`) o ya no existe (`404`): la página lo vuelve a pedir. */
  onConflict: () => void;
  /** Cancelar, Escape o clic fuera: ninguna envía nada. */
  onCancel: () => void;
  /** El diálogo ya se ha cerrado del todo (acabó la animación). */
  onExited?: () => void;
}

/**
 * Confirmación del archivado del calendario del comedor, a imagen de `DeleteCalendarModal`: no consulta nada
 * al abrirse y explica que el calendario quedará en solo lectura para siempre. Una sola confirmación con
 * guarda síncrona contra la doble pulsación; un `404` o un `409` lo resuelve la página con `onConflict` y
 * cualquier otro fallo se muestra dentro, sin cerrar el diálogo. Siempre está montado y se controla con
 * `calendar`, para que el foco vuelva al botón que lo abrió al cancelar; el foco empieza en «Cancelar», la
 * opción segura, y no hay «X» de cabecera. Mientras archiva, ni Escape ni el clic fuera lo cierran.
 */
export function ArchiveDiningCalendarModal({
  calendar,
  onArchived,
  onConflict,
  onCancel,
  onExited,
}: ArchiveDiningCalendarModalProps) {
  const { t } = useTranslation();
  const { authorizedFetch } = useSession();
  // Mientras el diálogo se cierra (animación) se sigue pintando el último calendario.
  const [lastCalendar, setLastCalendar] = useState(calendar);
  if (calendar && (calendar.id !== lastCalendar?.id || calendar.name !== lastCalendar.name)) {
    setLastCalendar(calendar);
  }
  const shown = calendar ?? lastCalendar;

  const [archiving, setArchiving] = useState(false);
  const [failedFor, setFailedFor] = useState<string | undefined>(undefined);
  const archivingRef = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  function cancel() {
    setFailedFor(undefined);
    onCancel();
  }

  async function confirm() {
    if (!calendar || archivingRef.current) {
      return;
    }
    archivingRef.current = true;
    setArchiving(true);
    setFailedFor(undefined);
    const outcome = await diningCalendarsService.archive(authorizedFetch, calendar.id);
    archivingRef.current = false;
    if (!mounted.current) {
      return;
    }
    setArchiving(false);
    switch (outcome.status) {
      case 'updated':
        onArchived(outcome.calendar);
        break;
      case 'archived':
      case 'notFound':
        onConflict();
        break;
      case 'unauthenticated':
        // `AuthenticatedLayout` ya lleva a /login al quedar la sesión sin validez.
        break;
      case 'validationError':
      case 'alreadyExists':
      case 'forbidden':
      case 'unavailable':
        setFailedFor(calendar.id);
        break;
    }
  }

  return (
    <Modal
      show={calendar !== null}
      onHide={archiving ? undefined : cancel}
      onExited={onExited}
      centered
      aria-labelledby={TITLE_ID}
    >
      <Modal.Header>
        <Modal.Title as="h2" id={TITLE_ID} className="h5">
          {t('dining.archiveModal.title', { name: shown?.name ?? '' })}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <p className="mb-0">{t('dining.archiveModal.body')}</p>

        {failedFor !== undefined && failedFor === calendar?.id && (
          <Alert variant="danger" role="alert" className="mt-3 mb-0">
            {t('dining.archiveModal.error')}
          </Alert>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={cancel} disabled={archiving} autoFocus>
          {t('dining.archiveModal.cancel')}
        </Button>
        <Button variant="danger" onClick={() => void confirm()} disabled={archiving}>
          {archiving ? t('dining.archiveModal.archiving') : t('dining.archiveModal.confirm')}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
