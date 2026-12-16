import { useEffect, useRef, useState } from 'react';
import Alert from 'react-bootstrap/Alert';
import Badge from 'react-bootstrap/Badge';
import Button from 'react-bootstrap/Button';
import Container from 'react-bootstrap/Container';
import Spinner from 'react-bootstrap/Spinner';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { DiningAttendanceSection } from '../components/DiningAttendanceSection';
import { ChartColumnIcon } from '../components/icons/ChartColumnIcon';
import { ListSection } from '../components/ListSection';
import { PageHeader } from '../components/PageHeader';
import {
  diningCalendarsService,
  type DiningCalendarSummary,
  type DiningPrice,
} from '../services/diningCalendarsService';
import { useSession } from '../session/SessionProvider';
import { priceOn } from '../utils/diningPrice';
import { formatEuros } from '../utils/euros';
import { formatIsoDate } from '../utils/isoDates';
import { madridToday } from '../utils/madridDate';

type ListState =
  | { status: 'loading' }
  | { status: 'error' }
  | {
      status: 'loaded';
      calendars: DiningCalendarSummary[];
      /** Precio de hoy del calendario vigente; `null` si no se ha podido leer. */
      currentPriceCents: number | null;
    };

/** El aviso de llegada: solo `{ diningNotice: <texto no vacío> }`, si no, se ignora. */
function noticeFrom(state: unknown): { key: 'created' | 'archived'; name: string } | undefined {
  if (typeof state !== 'object' || state === null) {
    return undefined;
  }
  const { diningCreated, diningArchived } = state as Record<string, unknown>;
  if (typeof diningArchived === 'string' && diningArchived !== '') {
    return { key: 'archived', name: diningArchived };
  }
  if (typeof diningCreated === 'string' && diningCreated !== '') {
    return { key: 'created', name: diningCreated };
  }
  return undefined;
}

/** El precio vigente hoy de un calendario con sus tramos, o `null`. */
function currentPrice(prices: readonly DiningPrice[]): number | null {
  return priceOn(prices, madridToday());
}

/**
 * Comedor (US-COMEDOR-1 y 2): cuelga de `AuthenticatedLayout` sin `RequireRole`, así que la ven los dos roles, que
 * tienen la sección «Pasar lista» (`DiningAttendanceSection`). Un `ADMIN` pide la lista de calendarios una sola
 * vez (también con `StrictMode`), con «Reintentar» si falla, y ve el calendario vigente (nombre, periodo, precio
 * de hoy, un enlace para verlo y otro a su informe «Recuentos y coste», US-COMEDOR-4) o, sin ninguno, «Crear calendario del comedor», y debajo los archivados. Un
 * `MEMBER` ve la sección y el texto de que únicamente los administradores configuran el calendario, sin pedir
 * nada de él al servidor. El aviso de crear o archivar llega en el estado de la navegación y se lee con una
 * guarda de tipo.
 */
export function DiningPage() {
  const { t, i18n } = useTranslation();
  const { authorizedFetch, state: session } = useSession();
  const location = useLocation();
  const [list, setList] = useState<ListState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const mounted = useRef(false);
  const requestedAttempt = useRef<number | undefined>(undefined);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const isAdmin = session.status === 'authenticated' && session.data.user.role === 'ADMIN';
  const authenticated = session.status === 'authenticated';
  const notice = noticeFrom(location.state);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!isAdmin || requestedAttempt.current === attempt) {
      return;
    }
    requestedAttempt.current = attempt;
    void (async () => {
      const outcome = await diningCalendarsService.list(authorizedFetch);
      if (!mounted.current) {
        return;
      }
      if (outcome.status === 'unauthenticated') {
        // `AuthenticatedLayout` ya lleva a /login al quedar la sesión sin validez.
        return;
      }
      if (outcome.status !== 'loaded') {
        setList({ status: 'error' });
        return;
      }
      const active = outcome.calendars.find(({ archivedAt }) => archivedAt === null);
      // El precio de hoy está en el detalle; si no se puede leer, el calendario se ve sin él.
      const detail = active ? await diningCalendarsService.get(authorizedFetch, active.id) : null;
      if (!mounted.current) {
        return;
      }
      setList({
        status: 'loaded',
        calendars: outcome.calendars,
        currentPriceCents:
          detail?.status === 'loaded' ? currentPrice(detail.calendar.prices) : null,
      });
    })();
  }, [attempt, authorizedFetch, isAdmin]);

  function retry() {
    setList({ status: 'loading' });
    setAttempt((current) => current + 1);
  }

  const language = i18n.language;
  const active =
    list.status === 'loaded'
      ? list.calendars.find(({ archivedAt }) => archivedAt === null)
      : undefined;
  const archived =
    list.status === 'loaded' ? list.calendars.filter(({ archivedAt }) => archivedAt !== null) : [];

  function periodOf(calendar: DiningCalendarSummary) {
    return t('dining.list.period', {
      start: formatIsoDate(calendar.startDate, language),
      end: formatIsoDate(calendar.endDate, language),
    });
  }

  return (
    <Container
      as="main"
      fluid="xxl"
      className="py-4 py-lg-5 px-3 px-lg-4"
      data-testid="dining-page"
    >
      <PageHeader
        eyebrow={t('dining.eyebrow')}
        title={t('dining.title')}
        titleId="dining-title"
        titleRef={titleRef}
        description={t('dining.description')}
      />

      {notice && (
        <Alert variant="success" role="status">
          {t(`dining.notice.${notice.key}`, {
            name: notice.name,
            interpolation: { escapeValue: false },
          })}
        </Alert>
      )}

      {!authenticated && (
        <div role="status" className="d-flex align-items-center gap-2">
          <Spinner animation="border" size="sm" aria-hidden="true" />
          <span>{t('dining.loading')}</span>
        </div>
      )}

      {authenticated && (
        <div className="mb-4">
          <DiningAttendanceSection />
        </div>
      )}

      {authenticated && !isAdmin && <p>{t('dining.memberOnly')}</p>}

      {isAdmin && list.status === 'loading' && (
        <div role="status" className="d-flex align-items-center gap-2">
          <Spinner animation="border" size="sm" aria-hidden="true" />
          <span>{t('dining.loading')}</span>
        </div>
      )}

      {isAdmin && list.status === 'error' && (
        <Alert variant="danger" role="alert">
          <p className="mb-2">{t('dining.loadError')}</p>
          <Button variant="outline-danger" size="sm" onClick={retry}>
            {t('dining.retry')}
          </Button>
        </Alert>
      )}

      {isAdmin && list.status === 'loaded' && (
        <div className="d-grid gap-4">
          <ListSection title={t('dining.list.activeTitle')} titleId="dining-active-title" framed>
            {active ? (
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
                <div>
                  <h3 className="h5 mb-1 text-break">
                    {active.name}{' '}
                    <Badge bg="success" className="align-middle">
                      {t('dining.status.active')}
                    </Badge>
                  </h3>
                  <p className="mb-1">{periodOf(active)}</p>
                  {list.currentPriceCents !== null && (
                    <p className="mb-0 text-body-secondary">
                      {t('dining.list.price', {
                        price: formatEuros(list.currentPriceCents, language),
                      })}
                    </p>
                  )}
                </div>
                <div className="d-flex flex-wrap gap-2">
                  <Link
                    className="btn btn-primary cs-dining-action d-inline-flex align-items-center justify-content-center"
                    to={`/comedor/calendarios/${active.id}`}
                    aria-label={t('dining.list.viewNamed', { name: active.name })}
                  >
                    {t('dining.list.view')}
                  </Link>
                  <Link
                    className="btn btn-outline-primary cs-dining-action d-inline-flex align-items-center justify-content-center gap-2"
                    to={`/comedor/calendarios/${active.id}/informe`}
                    aria-label={t('dining.report.linkNamed', {
                      name: active.name,
                      interpolation: { escapeValue: false },
                    })}
                  >
                    <ChartColumnIcon width={16} height={16} />
                    {t('dining.report.link')}
                  </Link>
                </div>
              </div>
            ) : (
              <div>
                <p className="fw-bold mb-1">{t('dining.list.empty')}</p>
                <p className="text-body-secondary">{t('dining.list.emptyHelp')}</p>
                <Link className="btn btn-primary" to="/comedor/calendarios/nuevo">
                  {t('dining.list.create')}
                </Link>
              </div>
            )}
          </ListSection>

          <ListSection
            title={t('dining.list.archivedTitle')}
            titleId="dining-archived-title"
            framed
          >
            {archived.length === 0 ? (
              <p className="mb-0 text-body-secondary">{t('dining.list.noArchived')}</p>
            ) : (
              <ul className="list-unstyled d-grid gap-3 mb-0">
                {archived.map((calendar) => (
                  <li
                    key={calendar.id}
                    className="d-flex flex-wrap align-items-center justify-content-between gap-2"
                  >
                    <div>
                      <h3 className="h6 mb-1 text-break">
                        {calendar.name}{' '}
                        <Badge bg="secondary" className="align-middle">
                          {t('dining.status.archived')}
                        </Badge>
                      </h3>
                      <p className="mb-0 text-body-secondary">{periodOf(calendar)}</p>
                    </div>
                    <Link
                      className="btn btn-outline-primary btn-sm"
                      to={`/comedor/calendarios/${calendar.id}`}
                      aria-label={t('dining.list.viewNamed', { name: calendar.name })}
                    >
                      {t('dining.list.view')}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </ListSection>
        </div>
      )}
    </Container>
  );
}
