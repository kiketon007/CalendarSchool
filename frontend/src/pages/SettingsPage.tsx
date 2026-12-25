import { useCallback, useEffect, useRef, useState } from 'react';
import Alert from 'react-bootstrap/Alert';
import Container from 'react-bootstrap/Container';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import { GoogleDriveSection } from '../components/GoogleDriveSection';
import { MealTypesSection } from '../components/MealTypesSection';
import { PageHeader } from '../components/PageHeader';
import { useSession } from '../session/SessionProvider';

const TITLE_ID = 'settings-title';

/** Parámetro con el que el retorno de Google vuelve a esta página (`/api/google-drive/oauth/callback`). */
const GOOGLE_DRIVE_PARAM = 'googleDrive';

/** Los resultados posibles del retorno y la variante del aviso de cada uno. */
const GOOGLE_DRIVE_RESULTS = {
  connected: 'success',
  noFolder: 'warning',
  cancelled: 'secondary',
  expired: 'danger',
  failed: 'danger',
} as const;

type GoogleDriveResult = keyof typeof GOOGLE_DRIVE_RESULTS;

/** El resultado del retorno de Google, o `null` si no viene o no es uno de los conocidos (se ignora). */
function googleDriveResultFrom(value: string | null): GoogleDriveResult | null {
  return value !== null && Object.hasOwn(GOOGLE_DRIVE_RESULTS, value)
    ? (value as GoogleDriveResult)
    : null;
}

/**
 * Configuración del colegio (US-CONFIG-MEALS), solo para administradores (`RequireRole` es una comodidad:
 * decide el backend). Se organiza en secciones con su propio encabezado para poder añadir otras opciones
 * después: los tipos de comida y la conexión con Google Drive (US-CONFIG-DRIVE). Al volver de Google, la página
 * lee `?googleDrive=<resultado>` una sola vez, lo anuncia en un `role="status"` y quita el parámetro con `replace`
 * (sin dejar otra entrada en el historial). Si el servidor responde `403` (el rol cambió con la página
 * abierta), la sesión se renueva y se sale a `/onboarding`, como en «Usuarios».
 */
export function SettingsPage() {
  const { t } = useTranslation();
  const { refresh } = useSession();
  const navigate = useNavigate();
  const mounted = useRef(false);
  const [searchParams, setSearchParams] = useSearchParams();
  // El aviso se lee al montar y se conserva en el estado aunque el parámetro desaparezca de la dirección.
  const [driveResult] = useState(() => googleDriveResultFrom(searchParams.get(GOOGLE_DRIVE_PARAM)));

  useEffect(() => {
    if (!searchParams.has(GOOGLE_DRIVE_PARAM)) {
      return;
    }
    const rest = new URLSearchParams(searchParams);
    rest.delete(GOOGLE_DRIVE_PARAM);
    setSearchParams(rest, { replace: true });
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  /** La interfaz iba por detrás del rol real: se renueva para conocerlo y se sale de aquí. */
  const leaveForOnboarding = useCallback(() => {
    void refresh().then(() => {
      if (mounted.current) {
        void navigate('/onboarding', { replace: true });
      }
    });
  }, [refresh, navigate]);

  return (
    <Container
      as="main"
      fluid="xxl"
      className="py-4 py-lg-5 px-3 px-lg-4"
      data-testid="settings-page"
    >
      <PageHeader
        eyebrow={t('settings.eyebrow')}
        title={t('settings.title')}
        titleId={TITLE_ID}
        description={t('settings.description')}
      />
      {driveResult !== null && (
        <Alert variant={GOOGLE_DRIVE_RESULTS[driveResult]} role="status">
          {t(`googleDrive.result.${driveResult}`)}
        </Alert>
      )}
      <div className="d-grid gap-4">
        <MealTypesSection onForbidden={leaveForOnboarding} />
        <GoogleDriveSection onForbidden={leaveForOnboarding} />
      </div>
    </Container>
  );
}
