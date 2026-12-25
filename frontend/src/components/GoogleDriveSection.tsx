import { useEffect, useRef, useState } from 'react';
import Alert from 'react-bootstrap/Alert';
import Button from 'react-bootstrap/Button';
import Spinner from 'react-bootstrap/Spinner';
import { useTranslation } from 'react-i18next';
import { googleDriveService, type GoogleDriveConnection } from '../services/googleDriveService';
import { useSession } from '../session/SessionProvider';
import { ConfirmDisconnectGoogleDriveModal } from './ConfirmDisconnectGoogleDriveModal';
import { ListSection } from './ListSection';

type ConnectionState =
  | { status: 'loading' }
  | { status: 'loaded'; connection: GoogleDriveConnection }
  | { status: 'error' };

const TITLE_ID = 'google-drive-title';

const NOT_CONNECTED: GoogleDriveConnection = {
  status: 'DISCONNECTED',
  accountEmail: null,
  folder: null,
  connectedAt: null,
};
const NOT_CONFIGURED: GoogleDriveConnection = { ...NOT_CONNECTED, status: 'NOT_CONFIGURED' };

interface GoogleDriveSectionProps {
  /** El servidor respondió `403`: el rol cambió con la página abierta. Quien monta la sección decide cómo salir. */
  onForbidden: () => void;
}

/**
 * Conexión del colegio con Google Drive (US-CONFIG-DRIVE), solo para administradores. Pide el estado una sola
 * vez (también con `StrictMode`) y pinta según el estado: no disponible (sin botones), no conectado,
 * conectado (cuenta, fecha y carpeta de destino como enlace a otra pestaña) o no válido. «Conectar con
 * Google» y «Cambiar carpeta» piden la autorización y navegan a Google **en la misma pestaña**: al volver,
 * `SettingsPage` lee `?googleDrive=` y esta sección vuelve a pedir el estado al montarse. «Desconectar» pide
 * confirmación y deja la sección en «No conectado» sin volver a pedirla. El email de la cuenta solo se muestra
 * como texto; nunca da nombre accesible a un control ni se guarda fuera de este estado.
 */
export function GoogleDriveSection({ onForbidden }: GoogleDriveSectionProps) {
  const { t, i18n } = useTranslation();
  const { authorizedFetch } = useSession();
  const [state, setState] = useState<ConnectionState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [isAuthorizing, setIsAuthorizing] = useState(false);
  const [authorizeFailed, setAuthorizeFailed] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const [disconnectFailed, setDisconnectFailed] = useState(false);
  // Guardas síncronas contra la doble pulsación: el estado no se actualiza entre dos pulsaciones del mismo ciclo.
  const isAuthorizingRef = useRef(false);
  const isDisconnectingRef = useRef(false);
  const mounted = useRef(false);
  // Intento ya pedido: en modo estricto el efecto se ejecuta dos veces, pero el estado se pide una.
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
    void googleDriveService.get(authorizedFetch).then((outcome) => {
      if (!mounted.current) {
        return;
      }
      switch (outcome.status) {
        case 'loaded':
          setState({ status: 'loaded', connection: outcome.connection });
          break;
        case 'forbidden':
          onForbidden();
          break;
        case 'unauthenticated':
          // `AuthenticatedLayout` ya lleva a /login al quedar la sesión sin validez.
          break;
        case 'unavailable':
          setState({ status: 'error' });
          break;
      }
    });
  }, [attempt, authorizedFetch, onForbidden]);

  const retry = () => {
    setState({ status: 'loading' });
    setAttempt((current) => current + 1);
  };

  const authorize = async () => {
    if (isAuthorizingRef.current) {
      return;
    }
    isAuthorizingRef.current = true;
    setIsAuthorizing(true);
    setAuthorizeFailed(false);
    const outcome = await googleDriveService.authorize(authorizedFetch);
    if (!mounted.current) {
      return;
    }
    if (outcome.status === 'started') {
      // Se sale de la aplicación en la misma pestaña: el botón sigue deshabilitado hasta que se abandona la página.
      window.location.assign(outcome.authorizationUrl);
      return;
    }
    isAuthorizingRef.current = false;
    setIsAuthorizing(false);
    switch (outcome.status) {
      case 'notConfigured':
        setState({ status: 'loaded', connection: NOT_CONFIGURED });
        break;
      case 'forbidden':
        onForbidden();
        break;
      case 'unauthenticated':
        break;
      case 'unavailable':
        setAuthorizeFailed(true);
        break;
    }
  };

  const disconnect = async () => {
    if (isDisconnectingRef.current) {
      return;
    }
    isDisconnectingRef.current = true;
    setIsDisconnecting(true);
    setDisconnectFailed(false);
    const outcome = await googleDriveService.disconnect(authorizedFetch);
    if (!mounted.current) {
      return;
    }
    isDisconnectingRef.current = false;
    setIsDisconnecting(false);
    setConfirmOpen(false);
    switch (outcome.status) {
      case 'disconnected':
        setState({ status: 'loaded', connection: NOT_CONNECTED });
        break;
      case 'forbidden':
        onForbidden();
        break;
      case 'unauthenticated':
        break;
      case 'unavailable':
        setDisconnectFailed(true);
        break;
    }
  };

  const connectButton = (labelKey: 'googleDrive.connect' | 'googleDrive.changeFolder') => (
    <Button
      variant="primary"
      disabled={isAuthorizing}
      onClick={() => void authorize()}
      className="cs-form-action"
    >
      {isAuthorizing ? t('googleDrive.connecting') : t(labelKey)}
    </Button>
  );

  const disconnectButton = (
    <Button
      variant="outline-danger"
      onClick={() => {
        setConfirmOpen(true);
      }}
      className="cs-form-action"
    >
      {t('googleDrive.disconnect')}
    </Button>
  );

  const body = (connection: GoogleDriveConnection) => {
    switch (connection.status) {
      case 'NOT_CONFIGURED':
        return <p className="mb-0">{t('googleDrive.notAvailable')}</p>;
      case 'DISCONNECTED':
        return (
          <>
            <p className="fw-semibold mb-1">{t('googleDrive.disconnected')}</p>
            <p className="text-body-secondary">{t('googleDrive.disconnectedHelp')}</p>
            <div className="d-flex flex-wrap gap-2">{connectButton('googleDrive.connect')}</div>
          </>
        );
      case 'INVALID':
        return (
          <>
            <p className="text-danger-emphasis">{t('googleDrive.invalid')}</p>
            <div className="d-flex flex-wrap gap-2">
              {connectButton('googleDrive.connect')}
              {disconnectButton}
            </div>
          </>
        );
      case 'CONNECTED':
        return (
          <>
            <p className="fw-semibold mb-1 text-break">
              {t('googleDrive.connectedAs', {
                email: connection.accountEmail,
                interpolation: { escapeValue: false },
              })}
            </p>
            {connection.connectedAt !== null && (
              <p className="text-body-secondary mb-1">
                {t('googleDrive.connectedOn', {
                  date: new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium' }).format(
                    new Date(connection.connectedAt),
                  ),
                })}
              </p>
            )}
            {connection.folder === null ? (
              <p>{t('googleDrive.noFolder')}</p>
            ) : (
              <p className="text-break">
                {t('googleDrive.folderLabel')}{' '}
                <a
                  href={`https://drive.google.com/drive/folders/${encodeURIComponent(connection.folder.id)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {connection.folder.name}
                  <span className="visually-hidden"> {t('googleDrive.newTab')}</span>
                </a>
              </p>
            )}
            <div className="d-flex flex-wrap gap-2">
              {connectButton('googleDrive.changeFolder')}
              {disconnectButton}
            </div>
          </>
        );
    }
  };

  return (
    <ListSection title={t('googleDrive.title')} titleId={TITLE_ID}>
      {state.status === 'loading' && (
        <div role="status" className="d-flex align-items-center gap-2">
          <Spinner animation="border" size="sm" aria-hidden="true" />
          <span>{t('googleDrive.loading')}</span>
        </div>
      )}

      {state.status === 'error' && (
        <Alert variant="danger" role="alert">
          <p className="mb-2">{t('googleDrive.loadError')}</p>
          <Button variant="outline-danger" onClick={retry} className="cs-form-action">
            {t('googleDrive.retry')}
          </Button>
        </Alert>
      )}

      {authorizeFailed && (
        <Alert variant="danger" role="alert">
          {t('googleDrive.authorizeError')}
        </Alert>
      )}

      {disconnectFailed && (
        <Alert variant="danger" role="alert">
          {t('googleDrive.disconnectError')}
        </Alert>
      )}

      {state.status === 'loaded' && body(state.connection)}

      <ConfirmDisconnectGoogleDriveModal
        show={confirmOpen}
        busy={isDisconnecting}
        onConfirm={() => void disconnect()}
        onCancel={() => {
          if (!isDisconnectingRef.current) {
            setConfirmOpen(false);
          }
        }}
      />
    </ListSection>
  );
}
