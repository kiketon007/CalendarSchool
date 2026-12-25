import Button from 'react-bootstrap/Button';
import Modal from 'react-bootstrap/Modal';
import { useTranslation } from 'react-i18next';

interface ConfirmDisconnectGoogleDriveModalProps {
  show: boolean;
  /** Hay una petición en curso: no se puede cerrar ni confirmar otra vez. */
  busy: boolean;
  onConfirm: () => void;
  /** Cancelar, Escape o clic fuera: ninguna envía nada. */
  onCancel: () => void;
}

/**
 * Confirmación de la desconexión de la cuenta de Google del colegio (US-CONFIG-DRIVE). Siempre está montado
 * y se controla con `show`, para que el foco vuelva al botón que lo abrió; el foco empieza en «Cancelar», la
 * opción segura. Mientras envía, no se puede cerrar.
 */
export function ConfirmDisconnectGoogleDriveModal({
  show,
  busy,
  onConfirm,
  onCancel,
}: ConfirmDisconnectGoogleDriveModalProps) {
  const { t } = useTranslation();

  return (
    <Modal
      show={show}
      onHide={onCancel}
      centered
      backdrop={busy ? 'static' : true}
      keyboard={!busy}
      aria-labelledby="confirm-disconnect-google-title"
    >
      <Modal.Header>
        <Modal.Title as="h2" id="confirm-disconnect-google-title" className="h5">
          {t('googleDrive.confirmDisconnect.title')}
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>{t('googleDrive.confirmDisconnect.message')}</Modal.Body>
      <Modal.Footer>
        <Button
          variant="secondary"
          onClick={onCancel}
          disabled={busy}
          autoFocus
          className="cs-form-action"
        >
          {t('googleDrive.confirmDisconnect.cancel')}
        </Button>
        <Button variant="danger" onClick={onConfirm} disabled={busy} className="cs-form-action">
          {busy
            ? t('googleDrive.confirmDisconnect.working')
            : t('googleDrive.confirmDisconnect.confirm')}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
