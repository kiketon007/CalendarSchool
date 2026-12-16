import { useEffect, useRef, useState } from 'react';
import Alert from 'react-bootstrap/Alert';
import Badge from 'react-bootstrap/Badge';
import Button from 'react-bootstrap/Button';
import Container from 'react-bootstrap/Container';
import Form from 'react-bootstrap/Form';
import Spinner from 'react-bootstrap/Spinner';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router';
import { PageHeader } from '../components/PageHeader';
import { useMediaQuery } from '../hooks/useMediaQuery';
import {
  diningReportsService,
  type DiningReport,
  type DiningReportDay,
  type DiningReportOutcome,
} from '../services/diningReportsService';
import { useSession } from '../session/SessionProvider';
import { diningReportFile } from '../utils/diningReportExport';
import {
  defaultReportDay,
  defaultReportMonth,
  monthRange,
  reportMonths,
} from '../utils/diningReportRanges';
import { downloadFile } from '../utils/download';
import { formatEuros } from '../utils/euros';
import { formatIsoDate, isRealDate } from '../utils/isoDates';

type View = 'dia' | 'mes' | 'calendario';
const VIEWS: readonly View[] = ['dia', 'mes', 'calendario'];
const VIEW_KEYS = { dia: 'day', mes: 'month', calendario: 'calendar' } as const;

type FailureKind = 'error' | 'notFound' | 'forbidden' | 'invalidRange';

type Shown =
  | { status: 'loading' }
  | { status: 'failed'; kind: FailureKind }
  | { status: 'loaded'; report: DiningReport };

function failureOf(outcome: DiningReportOutcome): FailureKind | null {
  switch (outcome.status) {
    case 'loaded':
    case 'unauthenticated':
      return null;
    case 'notFound':
      return 'notFound';
    case 'forbidden':
      return 'forbidden';
    case 'validationError':
      return 'invalidRange';
    case 'unavailable':
      return 'error';
  }
}

/**
 * Informe de recuentos y coste de un calendario del comedor (US-COMEDOR-3), solo para `ADMIN`: las pestañas Día,
 * Mes y Calendario, con su estado en la dirección (`?vista=`, `?fecha=` y `?mes=`) para que recargar o compartir
 * conserve la vista. Pide primero el informe del calendario completo (da el periodo y el «hoy» del servidor, y es
 * la pestaña «Calendario») y, para el día o el mes, uno por cambio de rango. Muestra el «coste registrado» con el
 * aviso de los días sin lista, el desglose por clase del día, las tablas de días y de clases (tarjetas por debajo
 * de 768 px) y «Exportar a HTML», que descarga las mismas cifras de la vista abierta.
 */
export function DiningReportPage() {
  const { t, i18n } = useTranslation();
  const { authorizedFetch } = useSession();
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const wide = useMediaQuery('(min-width: 768px)');
  const language = i18n.language;
  const mounted = useRef(false);
  const requestedFull = useRef<string | undefined>(undefined);
  const requestedRange = useRef<string | undefined>(undefined);
  const [attempt, setAttempt] = useState(0);
  const [full, setFull] = useState<Shown>({ status: 'loading' });
  const [ranged, setRanged] = useState<{ key: string; shown: Shown } | undefined>(undefined);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // El informe del calendario completo: el periodo, el «hoy» del servidor y la pestaña «Calendario».
  useEffect(() => {
    const key = `${id}|${String(attempt)}`;
    if (requestedFull.current === key) {
      return;
    }
    requestedFull.current = key;
    void diningReportsService.get(authorizedFetch, id).then((outcome) => {
      if (!mounted.current) {
        return;
      }
      const failure = failureOf(outcome);
      if (outcome.status === 'loaded') {
        setFull({ status: 'loaded', report: outcome.report });
      } else if (failure !== null) {
        setFull({ status: 'failed', kind: failure });
      }
    });
  }, [attempt, authorizedFetch, id]);

  const frame = full.status === 'loaded' ? full.report : undefined;
  const period = frame
    ? { startDate: frame.calendar.startDate, endDate: frame.calendar.endDate }
    : undefined;

  const requestedView = params.get('vista');
  const view: View = VIEWS.find((candidate) => candidate === requestedView) ?? 'dia';
  const requestedDay = params.get('fecha');
  const requestedMonth = params.get('mes');

  // El rango de la vista abierta, ya recortado al periodo; `null` es el periodo completo.
  let range: { from: string; to: string } | null | undefined;
  let day: string | undefined;
  let month: string | undefined;
  if (frame && period) {
    if (view === 'dia') {
      day =
        requestedDay !== null &&
        isRealDate(requestedDay) &&
        requestedDay >= period.startDate &&
        requestedDay <= period.endDate
          ? requestedDay
          : defaultReportDay(frame.today, period);
      range = { from: day, to: day };
    } else if (view === 'mes') {
      month =
        requestedMonth !== null && monthRange(requestedMonth, period) !== undefined
          ? requestedMonth
          : defaultReportMonth(frame.today, period);
      const found = monthRange(month, period);
      range = found ? { from: found.from, to: found.to } : null;
    } else {
      range = null;
    }
  }
  const rangeKey =
    range === undefined ? undefined : range === null ? 'all' : `${range.from}|${range.to}`;

  useEffect(() => {
    if (rangeKey === undefined || rangeKey === 'all' || range === undefined || range === null) {
      return;
    }
    const key = `${id}|${String(attempt)}|${rangeKey}`;
    if (requestedRange.current === key) {
      return;
    }
    requestedRange.current = key;
    setRanged({ key: rangeKey, shown: { status: 'loading' } });
    void diningReportsService.get(authorizedFetch, id, range).then((outcome) => {
      if (!mounted.current) {
        return;
      }
      const failure = failureOf(outcome);
      if (outcome.status === 'loaded') {
        setRanged({ key: rangeKey, shown: { status: 'loaded', report: outcome.report } });
      } else if (failure !== null) {
        setRanged({ key: rangeKey, shown: { status: 'failed', kind: failure } });
      }
    });
  }, [attempt, authorizedFetch, id, range, rangeKey]);

  function retry() {
    setFull({ status: 'loading' });
    setRanged(undefined);
    setAttempt((current) => current + 1);
  }

  function go(next: Record<string, string>) {
    setParams(next);
  }

  // Lo que se ve: el informe completo en «Calendario» y el del rango en las otras pestañas.
  let shown: Shown = full;
  if (full.status === 'loaded' && view !== 'calendario') {
    shown = ranged !== undefined && ranged.key === rangeKey ? ranged.shown : { status: 'loading' };
  }
  const report = shown.status === 'loaded' ? shown.report : undefined;
  const failedKind =
    full.status === 'failed' ? full.kind : shown.status === 'failed' ? shown.kind : null;

  const euros = (cents: number) => formatEuros(cents, language);
  const date = (value: string) => formatIsoDate(value, language);
  const monthLabel = (key: string) =>
    new Intl.DateTimeFormat(language, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
      new Date(`${key}-01T00:00:00Z`),
    );

  function exportReport() {
    if (report) {
      downloadFile(diningReportFile(report, t, language));
    }
  }

  return (
    <Container
      as="main"
      fluid="xxl"
      className="py-4 py-lg-5 px-3 px-lg-4"
      data-testid="dining-report-page"
    >
      <PageHeader
        eyebrow={t('dining.report.eyebrow')}
        title={t('dining.report.title')}
        titleId="dining-report-title"
        description={
          frame
            ? `${frame.calendar.name} · ${t('dining.report.periodOf', {
                from: date(frame.calendar.startDate),
                to: date(frame.calendar.endDate),
              })}`
            : undefined
        }
      />

      <p>
        <Link to={`/comedor/calendarios/${id}`}>{t('dining.report.back')}</Link>
      </p>

      {full.status === 'loading' && (
        <div role="status" className="d-flex align-items-center gap-2">
          <Spinner animation="border" size="sm" aria-hidden="true" />
          <span>{t('dining.report.loading')}</span>
        </div>
      )}

      {failedKind === 'notFound' && (
        <Alert variant="warning" role="alert">
          {t('dining.report.notFound')}
        </Alert>
      )}
      {failedKind === 'forbidden' && (
        <Alert variant="warning" role="alert">
          {t('dining.report.forbidden')}
        </Alert>
      )}
      {(failedKind === 'error' || failedKind === 'invalidRange') && (
        <Alert variant="danger" role="alert">
          <p className="mb-2">
            {failedKind === 'error'
              ? t('dining.report.loadError')
              : t('dining.report.invalidRange')}
          </p>
          <Button variant="outline-danger" size="sm" onClick={retry}>
            {t('dining.report.retry')}
          </Button>
        </Alert>
      )}

      {frame && period && (
        <>
          <nav aria-label={t('dining.report.tabs.label')} className="mb-3">
            <ul className="nav nav-tabs">
              {VIEWS.map((candidate) => (
                <li key={candidate} className="nav-item">
                  <Link
                    className={`nav-link${candidate === view ? ' active' : ''}`}
                    aria-current={candidate === view ? 'page' : undefined}
                    to={`?vista=${candidate}`}
                  >
                    {t(`dining.report.tabs.${VIEW_KEYS[candidate]}`)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {view === 'dia' && day !== undefined && (
            <Form.Group controlId="dining-report-day" className="mb-3">
              <Form.Label>{t('dining.report.dayLabel')}</Form.Label>
              <Form.Control
                type="date"
                value={day}
                min={period.startDate}
                max={period.endDate}
                className="w-auto"
                onChange={(event) => {
                  if (event.target.value !== '') {
                    go({ vista: 'dia', fecha: event.target.value });
                  }
                }}
              />
            </Form.Group>
          )}
          {view === 'mes' && month !== undefined && (
            <Form.Group controlId="dining-report-month" className="mb-3">
              <Form.Label>{t('dining.report.monthLabel')}</Form.Label>
              <Form.Select
                value={month}
                className="w-auto"
                onChange={(event) => {
                  go({ vista: 'mes', mes: event.target.value });
                }}
              >
                {reportMonths(period).map(({ key }) => (
                  <option key={key} value={key}>
                    {monthLabel(key)}
                  </option>
                ))}
              </Form.Select>
            </Form.Group>
          )}

          {shown.status === 'loading' && (
            <div role="status" className="d-flex align-items-center gap-2">
              <Spinner animation="border" size="sm" aria-hidden="true" />
              <span>{t('dining.report.loading')}</span>
            </div>
          )}

          {report && (
            <ReportBody
              report={report}
              single={view === 'dia'}
              wide={wide}
              euros={euros}
              date={date}
              onExport={exportReport}
            />
          )}
        </>
      )}
    </Container>
  );
}

interface ReportBodyProps {
  report: DiningReport;
  /** La pestaña «Día»: el desglose por clase en vez de las tablas. */
  single: boolean;
  wide: boolean;
  euros: (cents: number) => string;
  date: (value: string) => string;
  onExport: () => void;
}

function StatusText({ day }: { day: DiningReportDay }) {
  const { t } = useTranslation();
  const variant = {
    COMPLETE: 'success',
    INCOMPLETE: 'warning',
    NO_LIST: 'danger',
    PENDING: 'secondary',
  }[day.status];
  return (
    <Badge bg={variant} text={variant === 'warning' ? 'dark' : undefined}>
      {t(`dining.report.status.${day.status}`)}
    </Badge>
  );
}

function ReportBody({ report, single, wide, euros, date, onExport }: ReportBodyProps) {
  const { t } = useTranslation();
  const { totals } = report;
  const dayClasses = single ? (report.days[0]?.classes ?? []) : [];

  return (
    <div className="d-grid gap-4">
      <section aria-labelledby="dining-report-totals" className="cs-card">
        <div className="d-flex flex-wrap align-items-start justify-content-between gap-3">
          <div>
            <h2 id="dining-report-totals" className="h5">
              {t('dining.report.periodOf', { from: date(report.from), to: date(report.to) })}
            </h2>
            <dl className="d-flex flex-wrap gap-4 mb-2">
              <div>
                <dt className="fw-normal text-body-secondary">
                  {t('dining.report.cards.attendees')}
                </dt>
                <dd className="h3 mb-0" data-testid="dining-report-attendees">
                  {totals.attendees}
                </dd>
              </div>
              <div>
                <dt className="fw-normal text-body-secondary">{t('dining.report.cards.cost')}</dt>
                <dd className="h3 mb-0" data-testid="dining-report-cost">
                  {euros(totals.costCents)}
                </dd>
              </div>
            </dl>
            <ul
              className="list-unstyled mb-0 text-body-secondary"
              data-testid="dining-report-notes"
            >
              {report.upToToday && <li>{t('dining.report.cards.upToToday')}</li>}
              {totals.daysWithoutList > 0 && (
                <li>
                  {t('dining.report.cards.daysWithoutList', { count: totals.daysWithoutList })}
                </li>
              )}
              {totals.incompleteDays > 0 && (
                <li>{t('dining.report.cards.incompleteDays', { count: totals.incompleteDays })}</li>
              )}
              {totals.pendingDays > 0 && (
                <li>{t('dining.report.cards.pendingDays', { count: totals.pendingDays })}</li>
              )}
            </ul>
          </div>
          <Button variant="outline-primary" onClick={onExport}>
            {t('dining.report.export.button')}
          </Button>
        </div>
      </section>

      {single ? (
        <section aria-labelledby="dining-report-day-title" className="cs-card">
          <h2 id="dining-report-day-title" className="h5">
            {t('dining.report.day.title')} {report.days[0] && <StatusText day={report.days[0]} />}
          </h2>
          {report.days.length === 0 ? (
            <p className="mb-0">{t('dining.report.tables.noDays')}</p>
          ) : (
            <ul className="list-unstyled d-grid gap-2 mb-0">
              {dayClasses.map((row) => (
                <li
                  key={row.classId}
                  className="d-flex flex-wrap align-items-center justify-content-between gap-2 border rounded p-2"
                >
                  <span className="text-break">
                    {t('dining.report.tables.classOption', {
                      course: row.courseName,
                      class: row.className,
                      interpolation: { escapeValue: false },
                    })}
                  </span>
                  <span>
                    <Badge bg={row.listed ? 'success' : 'danger'} className="me-2">
                      {row.listed
                        ? t('dining.report.day.listed')
                        : t('dining.report.day.notListed')}
                    </Badge>
                    {row.attendees} · {euros(row.costCents)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <>
          <section aria-labelledby="dining-report-days-title" className="cs-card">
            <h2 id="dining-report-days-title" className="h5">
              {t('dining.report.tables.daysTitle')}
            </h2>
            {report.days.length === 0 ? (
              <p className="mb-0">{t('dining.report.tables.noDays')}</p>
            ) : wide ? (
              <table className="table align-middle mb-0" aria-labelledby="dining-report-days-title">
                <thead>
                  <tr>
                    <th scope="col">{t('dining.report.tables.date')}</th>
                    <th scope="col">{t('dining.report.tables.status')}</th>
                    <th scope="col" className="text-end">
                      {t('dining.report.tables.attendees')}
                    </th>
                    <th scope="col" className="text-end">
                      {t('dining.report.tables.price')}
                    </th>
                    <th scope="col" className="text-end">
                      {t('dining.report.tables.cost')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {report.days.map((day) => (
                    <tr key={day.date}>
                      <th scope="row">{date(day.date)}</th>
                      <td>
                        <StatusText day={day} />
                      </td>
                      <td className="text-end">{day.attendees}</td>
                      <td className="text-end">{euros(day.priceCents)}</td>
                      <td className="text-end">{euros(day.costCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <ul
                className="list-unstyled d-grid gap-2 mb-0"
                aria-labelledby="dining-report-days-title"
              >
                {report.days.map((day) => (
                  <li key={day.date} className="border rounded p-2">
                    <h3 className="h6 mb-1">
                      {date(day.date)} <StatusText day={day} />
                    </h3>
                    <p className="mb-0">
                      {t('dining.report.tables.attendees')}: {day.attendees} ·{' '}
                      {t('dining.report.tables.price')}: {euros(day.priceCents)} ·{' '}
                      {t('dining.report.tables.cost')}: {euros(day.costCents)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="dining-report-classes-title" className="cs-card">
            <h2 id="dining-report-classes-title" className="h5">
              {t('dining.report.tables.classesTitle')}
            </h2>
            {report.classes.length === 0 ? (
              <p className="mb-0">{t('dining.report.tables.noClasses')}</p>
            ) : wide ? (
              <table
                className="table align-middle mb-0"
                aria-labelledby="dining-report-classes-title"
              >
                <thead>
                  <tr>
                    <th scope="col">{t('dining.report.tables.class')}</th>
                    <th scope="col" className="text-end">
                      {t('dining.report.tables.attendees')}
                    </th>
                    <th scope="col" className="text-end">
                      {t('dining.report.tables.cost')}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {report.classes.map((row) => (
                    <tr key={row.classId}>
                      <th scope="row" className="text-break">
                        {t('dining.report.tables.classOption', {
                          course: row.courseName,
                          class: row.className,
                          interpolation: { escapeValue: false },
                        })}
                      </th>
                      <td className="text-end">{row.attendees}</td>
                      <td className="text-end">{euros(row.costCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <ul
                className="list-unstyled d-grid gap-2 mb-0"
                aria-labelledby="dining-report-classes-title"
              >
                {report.classes.map((row) => (
                  <li key={row.classId} className="border rounded p-2">
                    <h3 className="h6 mb-1 text-break">
                      {t('dining.report.tables.classOption', {
                        course: row.courseName,
                        class: row.className,
                        interpolation: { escapeValue: false },
                      })}
                    </h3>
                    <p className="mb-0">
                      {t('dining.report.tables.attendees')}: {row.attendees} ·{' '}
                      {t('dining.report.tables.cost')}: {euros(row.costCents)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
