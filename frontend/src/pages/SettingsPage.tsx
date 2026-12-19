import { useCallback, useEffect, useRef } from 'react';
import Container from 'react-bootstrap/Container';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { MealTypesSection } from '../components/MealTypesSection';
import { PageHeader } from '../components/PageHeader';
import { useSession } from '../session/SessionProvider';

const TITLE_ID = 'settings-title';

/**
 * Configuración del colegio (US-CONFIG-MEALS), solo para administradores (`RequireRole` es una comodidad:
 * decide el backend). Se organiza en secciones con su propio encabezado para poder añadir otras opciones
 * después; hoy solo hay una, los tipos de comida. Si el servidor responde `403` (el rol cambió con la página
 * abierta), la sesión se renueva y se sale a `/onboarding`, como en «Usuarios».
 */
export function SettingsPage() {
  const { t } = useTranslation();
  const { refresh } = useSession();
  const navigate = useNavigate();
  const mounted = useRef(false);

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
      <MealTypesSection onForbidden={leaveForOnboarding} />
    </Container>
  );
}
