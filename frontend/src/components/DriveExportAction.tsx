import { useEffect, useRef, useState } from 'react';
import Alert from 'react-bootstrap/Alert';
import Button from 'react-bootstrap/Button';
import Form from 'react-bootstrap/Form';
import { Trans, useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import {
  diningDriveExportService,
  type DiningDriveExportOutcome,
} from '../services/diningDriveExportService';
import { useSession } from '../session/SessionProvider';
import { formatNumericDate } from '../utils/isoDates';

/** Lo que la página sabe de la conexión de Google Drive del colegio al abrir el informe. */
export type DriveConnectionState = 'ready' | 'needsConnection' | 'invalid';

interface DriveExportActionProps {
  calendarId: string;
  /** El día del informe (`AAAA-MM-DD`). El aviso de una exportación se olvida al cambiar de día (`key`). */
  day: string;
  /** El día tiene comedor: sin comedor no hay nada que exportar. */
  hasDining: boolean;
  connection: DriveConnectionState;
  /** Google rechazó el permiso al exportar: la página deshabilita el botón. */
  onInvalid: () => void;
  /** `403`: se trata como el resto del informe. */
  onForbidden: () => void;
}

const HINT_ID = 'dining-drive-hint';
const NOTICE_ID = 'dining-drive-notice';

/** Un texto con la palabra «Configuración» como enlace a `/configuracion`. */
function SettingsText({ i18nKey }: { i18nKey: string }) {
  return <Trans i18nKey={i18nKey} components={{ settings: <Link to="/configuracion" /> }} />;
}

/**
 * Exportar el informe de un día a la hoja de Google del colegio (US-COMEDOR-20): el botón con su ayuda («Sustituye
 * el contenido de la hoja»), el aviso de que falta la conexión y el resultado, que se anuncia en un `role="status"`
 * con el enlace a la hoja o en un `role="alert"` si falla. Una sola exportación a la vez (una `ref` síncrona
 * además del botón deshabilitado) y, si la respuesta llega cuando ya se cambió de día, no pinta nada pero sí avisa
 * a la página de una conexión no válida o de un `403`.
 */
export function DriveExportAction({
  calendarId,
  day,
  hasDining,
  connection,
  onInvalid,
  onForbidden,
}: DriveExportActionProps) {
  const { t } = useTranslation();
  const { authorizedFetch } = useSession();
  const mounted = useRef(false);
  const pendingRef = useRef(false);
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState<DiningDriveExportOutcome | undefined>(undefined);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function exportDay() {
    if (pendingRef.current) {
      return;
    }
    pendingRef.current = true;
    setPending(true);
    setOutcome(undefined);
    const result = await diningDriveExportService.exportDay(authorizedFetch, calendarId, day);
    pendingRef.current = false;
    if (result.status === 'connectionInvalid') {
      onInvalid();
    } else if (result.status === 'forbidden') {
      onForbidden();
    }
    if (mounted.current) {
      setPending(false);
      setOutcome(result);
    }
  }

  const notice =
    connection === 'needsConnection'
      ? 'dining.report.drive.notConnected'
      : connection === 'invalid'
        ? 'dining.report.drive.connectionInvalid'
        : undefined;
  const describedBy = notice === undefined ? HINT_ID : `${HINT_ID} ${NOTICE_ID}`;

  return (
    <div className="d-grid gap-2 mw-100" data-testid="dining-drive-export">
      <Button
        variant="outline-primary"
        className="cs-dining-action"
        disabled={connection !== 'ready' || !hasDining || pending}
        aria-describedby={describedBy}
        onClick={() => {
          void exportDay();
        }}
      >
        {pending ? t('dining.report.drive.exporting') : t('dining.report.drive.button')}
      </Button>
      <Form.Text id={HINT_ID} className="mt-0">
        {t('dining.report.drive.hint')}
      </Form.Text>
      {notice !== undefined && (
        <p id={NOTICE_ID} className="mb-0 text-body-secondary text-break">
          <SettingsText i18nKey={notice} />
        </p>
      )}
      <ExportResult outcome={outcome} day={day} />
    </div>
  );
}

function ExportResult({
  outcome,
  day,
}: {
  outcome: DiningDriveExportOutcome | undefined;
  day: string;
}) {
  const { t } = useTranslation();
  if (outcome === undefined) {
    return null;
  }
  if (outcome.status === 'exported') {
    return (
      <p role="status" className="mb-0 text-break">
        {t('dining.report.drive.exported', { date: formatNumericDate(day) })}{' '}
        <a href={outcome.export.spreadsheetUrl} target="_blank" rel="noopener noreferrer">
          {t('dining.report.drive.openSheet')}
        </a>
      </p>
    );
  }
  const key =
    outcome.status === 'notConnected' || outcome.status === 'notConfigured'
      ? 'dining.report.drive.notConnected'
      : outcome.status === 'connectionInvalid'
        ? 'dining.report.drive.connectionInvalid'
        : outcome.status === 'folderUnavailable'
          ? 'dining.report.drive.folderUnavailable'
          : undefined;
  return (
    <Alert
      variant={key === undefined ? 'danger' : 'warning'}
      role="alert"
      className="mb-0 text-break"
    >
      {key === undefined ? t('dining.report.drive.failed') : <SettingsText i18nKey={key} />}
    </Alert>
  );
}
