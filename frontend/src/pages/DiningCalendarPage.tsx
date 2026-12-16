import { useEffect, useRef, useState, type FormEvent } from 'react';
import Alert from 'react-bootstrap/Alert';
import Badge from 'react-bootstrap/Badge';
import Button from 'react-bootstrap/Button';
import Container from 'react-bootstrap/Container';
import Form from 'react-bootstrap/Form';
import Spinner from 'react-bootstrap/Spinner';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { ArchiveDiningCalendarModal } from '../components/ArchiveDiningCalendarModal';
import { DiningField } from '../components/DiningField';
import { DiningMonthGrid } from '../components/DiningMonthGrid';
import { PageHeader } from '../components/PageHeader';
import {
  diningCalendarsService,
  type DiningCalendar,
  type UpdateDiningCalendarOutcome,
} from '../services/diningCalendarsService';
import { useSession } from '../session/SessionProvider';
import { diningFieldMessage } from '../utils/diningMessages';
import { formatEuros } from '../utils/euros';
import { formatIsoDate, priceChangeDate } from '../utils/isoDates';
import { madridToday } from '../utils/madridDate';
import {
  diningErrorsFromServer,
  hasDiningDataChanges,
  priceCentsOf,
  validateClosedRange,
  validateDiningCalendar,
  validatePriceText,
  workingDaysBetween,
  type DiningCalendarErrors,
} from '../validation/diningCalendarValidation';

type PageState =
  | { status: 'loading' }
  | { status: 'loaded'; calendar: DiningCalendar }
  | { status: 'notFound' }
  | { status: 'error' };

/** Lo que dice una sección tras guardar: un éxito (`role="status"`) o un fallo (`role="alert"`). */
interface SectionMessage {
  kind: 'success' | 'error';
  text: string;
}

/** Lo que cada sección necesita de la página: sustituir el calendario y avisar de lo que no es suyo. */
interface SectionProps {
  calendar: DiningCalendar;
  today: string;
  onCalendar: (calendar: DiningCalendar) => void;
  /** El calendario está archivado o ya no existe: la página lo vuelve a pedir. */
  onConflict: (kind: 'archived' | 'notFound') => void;
}

/** El aviso de llegada: solo `{ diningCreated: <texto no vacío> }`, si no, se ignora. */
function createdNameFrom(state: unknown): string | undefined {
  if (typeof state !== 'object' || state === null) {
    return undefined;
  }
  const { diningCreated } = state as Record<string, unknown>;
  return typeof diningCreated === 'string' && diningCreated !== '' ? diningCreated : undefined;
}

function sameSet(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  return a.size === b.size && [...a].every((value) => b.has(value));
}

function SectionAlert({ message }: { message: SectionMessage | undefined }) {
  if (message === undefined) {
    return null;
  }
  return message.kind === 'success' ? (
    <Alert variant="success" role="status" className="mt-3 mb-0">
      {message.text}
    </Alert>
  ) : (
    <Alert variant="danger" role="alert" className="mt-3 mb-0">
      {message.text}
    </Alert>
  );
}

/**
 * Días sin comedor: cuadrícula por mes y formulario de rango. El borrador es un conjunto que solo existe
 * mientras hay cambios sin guardar (`null` = lo guardado); nada se envía hasta «Guardar los días», que solo se
 * habilita con diferencias y lleva guarda síncrona.
 */
function DaysSection({ calendar, onCalendar, onConflict }: SectionProps) {
  const { t, i18n } = useTranslation();
  const { authorizedFetch } = useSession();
  const saved = new Set(calendar.closedDays);
  const [draft, setDraft] = useState<ReadonlySet<string> | null>(null);
  const closed = draft ?? saved;
  const changed = draft !== null && !sameSet(draft, saved);
  const [range, setRange] = useState({ from: '', to: '' });
  const [rangeError, setRangeError] = useState<{ field: 'from' | 'to'; code: string }>();
  const [message, setMessage] = useState<SectionMessage>();
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const archived = calendar.archivedAt !== null;

  function toggle(date: string) {
    const next = new Set(closed);
    if (next.has(date)) {
      next.delete(date);
    } else {
      next.add(date);
    }
    setMessage(undefined);
    setDraft(next);
  }

  function applyRange(mark: boolean) {
    const problem = validateClosedRange(range.from, range.to, calendar);
    setRangeError(problem);
    if (problem) {
      document
        .getElementById(problem.field === 'from' ? 'dining-range-from' : 'dining-range-to')
        ?.focus();
      return;
    }
    const next = new Set(closed);
    for (const day of workingDaysBetween(range.from, range.to)) {
      if (mark) {
        next.add(day);
      } else {
        next.delete(day);
      }
    }
    setMessage(undefined);
    setDraft(next);
  }

  async function save() {
    if (savingRef.current || !changed) {
      return;
    }
    savingRef.current = true;
    setSaving(true);
    const sent = [...closed].sort();
    const outcome = await diningCalendarsService.replaceClosedDays(
      authorizedFetch,
      calendar.id,
      sent,
    );
    savingRef.current = false;
    setSaving(false);
    switch (outcome.status) {
      case 'updated':
        setDraft(null);
        onCalendar(outcome.calendar);
        setMessage({ kind: 'success', text: t('dining.calendar.days.saved') });
        break;
      case 'archived':
      case 'notFound':
        onConflict(outcome.status);
        break;
      case 'unauthenticated':
        // `AuthenticatedLayout` ya lleva a /login al quedar la sesión sin validez.
        break;
      case 'forbidden':
        setMessage({ kind: 'error', text: t('dining.calendar.forbidden') });
        break;
      case 'validationError': {
        // Los días que ya tienen lista dan `NOT_ALLOWED` en su posición del cuerpo: se nombran y las marcas
        // se conservan para que la persona las revise.
        const withList = outcome.details.flatMap(({ field, code }) => {
          const position = /^closedDays\[(\d+)\]$/u.exec(field)?.[1];
          const date = position === undefined ? undefined : sent[Number(position)];
          return code === 'NOT_ALLOWED' && date !== undefined ? [date] : [];
        });
        setMessage({
          kind: 'error',
          text:
            withList.length > 0
              ? t('dining.calendar.days.lists', {
                  dates: withList.map((date) => formatIsoDate(date, i18n.language)).join(', '),
                })
              : t('dining.calendar.saveError'),
        });
        break;
      }
      case 'alreadyExists':
      case 'daysWithoutList':
      case 'unavailable':
        setMessage({ kind: 'error', text: t('dining.calendar.saveError') });
        break;
    }
  }

  const rangeMessage = (field: 'from' | 'to') =>
    rangeError?.field === field ? diningFieldMessage(t, field, rangeError.code) : undefined;

  return (
    <section aria-labelledby="dining-days-title" className="cs-card">
      <h2 id="dining-days-title" className="h4">
        {t('dining.calendar.days.title')}
      </h2>
      <p className="text-body-secondary">{t('dining.calendar.days.intro')}</p>

      {!archived && (
        <>
          <Form
            noValidate
            className="mb-4"
            aria-labelledby="dining-range-title"
            onSubmit={(event) => {
              event.preventDefault();
            }}
          >
            <h3 id="dining-range-title" className="h6">
              {t('dining.calendar.range.title')}
            </h3>
            <div className="d-flex flex-wrap gap-3 align-items-start">
              <DiningField
                id="dining-range-from"
                label={t('dining.calendar.range.from')}
                type="date"
                value={range.from}
                onChange={(value) => {
                  setRange((current) => ({ ...current, from: value }));
                  setRangeError(undefined);
                }}
                error={rangeMessage('from')}
              />
              <DiningField
                id="dining-range-to"
                label={t('dining.calendar.range.to')}
                type="date"
                value={range.to}
                onChange={(value) => {
                  setRange((current) => ({ ...current, to: value }));
                  setRangeError(undefined);
                }}
                error={rangeMessage('to')}
              />
            </div>
            <div className="d-flex flex-wrap gap-2">
              <Button
                variant="outline-primary"
                onClick={() => {
                  applyRange(true);
                }}
              >
                {t('dining.calendar.range.mark')}
              </Button>
              <Button
                variant="outline-secondary"
                onClick={() => {
                  applyRange(false);
                }}
              >
                {t('dining.calendar.range.unmark')}
              </Button>
            </div>
          </Form>
          <p className="text-body-secondary">{t('dining.calendar.days.legend')}</p>
        </>
      )}

      <DiningMonthGrid
        startDate={calendar.startDate}
        endDate={calendar.endDate}
        closedDays={closed}
        onToggle={archived ? undefined : toggle}
      />

      <p role="status" className="mt-3 mb-0 fw-bold">
        {t('dining.calendar.days.count', { count: closed.size })}
        {changed && ` · ${t('dining.calendar.days.unsaved')}`}
      </p>

      {!archived && (
        <div className="d-flex flex-wrap gap-2 mt-3">
          <Button variant="primary" disabled={!changed || saving} onClick={() => void save()}>
            {saving ? t('dining.calendar.days.saving') : t('dining.calendar.days.save')}
          </Button>
          <Button
            variant="outline-secondary"
            disabled={!changed || saving}
            onClick={() => {
              setDraft(null);
            }}
          >
            {t('dining.calendar.days.discard')}
          </Button>
        </div>
      )}
      <SectionAlert message={message} />
    </section>
  );
}

/** Precio: los tramos y, en un calendario vigente, el formulario del nuevo precio. */
function PriceSection({ calendar, today, onCalendar, onConflict }: SectionProps) {
  const { t, i18n } = useTranslation();
  const { authorizedFetch } = useSession();
  const [price, setPrice] = useState('');
  const [errorCode, setErrorCode] = useState<string>();
  const [message, setMessage] = useState<SectionMessage>();
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const archived = calendar.archivedAt !== null;
  const language = i18n.language;
  const appliesFrom = priceChangeDate(today, calendar.startDate, calendar.endDate);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (savingRef.current || appliesFrom === null) {
      return;
    }
    const code = validatePriceText(price);
    setErrorCode(code);
    const priceCents = priceCentsOf(price);
    if (code !== undefined || priceCents === null) {
      document.getElementById('dining-new-price')?.focus();
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setMessage(undefined);
    const outcome = await diningCalendarsService.changePrice(
      authorizedFetch,
      calendar.id,
      priceCents,
    );
    savingRef.current = false;
    setSaving(false);
    switch (outcome.status) {
      case 'updated':
        onCalendar(outcome.calendar);
        setPrice('');
        setMessage({
          kind: 'success',
          text: t('dining.calendar.price.saved', { date: formatIsoDate(appliesFrom, language) }),
        });
        break;
      case 'validationError': {
        const fromServer = diningErrorsFromServer(outcome.details);
        setErrorCode(fromServer.price);
        break;
      }
      case 'archived':
      case 'notFound':
        onConflict(outcome.status);
        break;
      case 'unauthenticated':
        // `AuthenticatedLayout` ya lleva a /login al quedar la sesión sin validez.
        break;
      case 'forbidden':
        setMessage({ kind: 'error', text: t('dining.calendar.forbidden') });
        break;
      case 'alreadyExists':
      case 'unavailable':
        setMessage({ kind: 'error', text: t('dining.calendar.saveError') });
        break;
    }
  }

  return (
    <section aria-labelledby="dining-price-title" className="cs-card">
      <h2 id="dining-price-title" className="h4">
        {t('dining.calendar.price.title')}
      </h2>
      <p className="text-body-secondary">{t('dining.calendar.price.intro')}</p>

      <h3 id="dining-tiers-title" className="h6">
        {t('dining.calendar.price.tiers')}
      </h3>
      <ul aria-labelledby="dining-tiers-title" className="mb-3">
        {calendar.prices.map(({ effectiveFrom, priceCents }) => (
          <li key={effectiveFrom}>
            {t('dining.calendar.price.from', { date: formatIsoDate(effectiveFrom, language) })}
            {': '}
            <strong>
              {t('dining.calendar.price.amount', { price: formatEuros(priceCents, language) })}
            </strong>
          </li>
        ))}
      </ul>

      {!archived && (
        <Form noValidate onSubmit={(event) => void submit(event)}>
          <DiningField
            id="dining-new-price"
            label={t('dining.calendar.price.newPrice')}
            value={price}
            onChange={(value) => {
              setPrice(value);
              setErrorCode(undefined);
            }}
            error={errorCode === undefined ? undefined : diningFieldMessage(t, 'price', errorCode)}
            help={
              appliesFrom === null
                ? t('dining.calendar.price.periodEnded')
                : t('dining.calendar.price.appliesFrom', {
                    date: formatIsoDate(appliesFrom, language),
                  })
            }
            inputMode="decimal"
            autoComplete="off"
            disabled={appliesFrom === null}
          />
          <Button type="submit" variant="primary" disabled={saving || appliesFrom === null}>
            {saving ? t('dining.calendar.price.submitting') : t('dining.calendar.price.submit')}
          </Button>
        </Form>
      )}
      <SectionAlert message={message} />
    </section>
  );
}

/** Datos: el nombre y el periodo de un calendario vigente. «Guardar» solo se habilita con cambios. */
function DataSection({ calendar, onCalendar, onConflict }: SectionProps) {
  const { t } = useTranslation();
  const { authorizedFetch } = useSession();
  const [values, setValues] = useState({
    name: calendar.name,
    startDate: calendar.startDate,
    endDate: calendar.endDate,
  });
  const [errors, setErrors] = useState<DiningCalendarErrors>({});
  const [message, setMessage] = useState<SectionMessage>();
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const changed = hasDiningDataChanges(calendar, values);
  const periodIsValid = Object.keys(validateDiningCalendar(values)).length === 0;
  // Los días sin comedor que quedarían fuera del nuevo periodo se borran al guardar: se avisa antes.
  const dropped = periodIsValid
    ? calendar.closedDays.filter((day) => day < values.startDate || day > values.endDate).length
    : 0;

  function setField(field: keyof typeof values, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setMessage(undefined);
  }

  function focusFirst(found: DiningCalendarErrors) {
    const ids = {
      name: 'dining-data-name',
      startDate: 'dining-data-start',
      endDate: 'dining-data-end',
    };
    const first = (['name', 'startDate', 'endDate'] as const).find((field) => found[field]);
    if (first !== undefined) {
      document.getElementById(ids[first])?.focus();
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (savingRef.current || !changed) {
      return;
    }
    const found = validateDiningCalendar(values);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      focusFirst(found);
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setMessage(undefined);
    const clean = values.name.normalize('NFC').trim().replace(/\s+/gu, ' ');
    const outcome: UpdateDiningCalendarOutcome = await diningCalendarsService.update(
      authorizedFetch,
      calendar.id,
      {
        ...(clean === calendar.name ? {} : { name: clean }),
        ...(values.startDate === calendar.startDate ? {} : { startDate: values.startDate }),
        ...(values.endDate === calendar.endDate ? {} : { endDate: values.endDate }),
      },
    );
    savingRef.current = false;
    setSaving(false);
    switch (outcome.status) {
      case 'updated':
        onCalendar(outcome.calendar);
        setMessage({ kind: 'success', text: t('dining.calendar.data.saved') });
        break;
      case 'validationError': {
        const fromServer = diningErrorsFromServer(outcome.details);
        setErrors(fromServer);
        focusFirst(fromServer);
        break;
      }
      case 'alreadyExists': {
        const taken: DiningCalendarErrors = { name: 'DUPLICATE' };
        setErrors(taken);
        focusFirst(taken);
        break;
      }
      case 'archived':
      case 'notFound':
        onConflict(outcome.status);
        break;
      case 'unauthenticated':
        // `AuthenticatedLayout` ya lleva a /login al quedar la sesión sin validez.
        break;
      case 'forbidden':
        setMessage({ kind: 'error', text: t('dining.calendar.forbidden') });
        break;
      case 'unavailable':
        setMessage({ kind: 'error', text: t('dining.calendar.saveError') });
        break;
    }
  }

  const error = (field: 'name' | 'startDate' | 'endDate') => {
    const code = errors[field];
    return code === undefined ? undefined : diningFieldMessage(t, field, code);
  };

  return (
    <section aria-labelledby="dining-data-title" className="cs-card">
      <h2 id="dining-data-title" className="h4">
        {t('dining.calendar.data.title')}
      </h2>
      <Form noValidate onSubmit={(event) => void submit(event)} style={{ maxWidth: '32rem' }}>
        <DiningField
          id="dining-data-name"
          label={t('dining.calendar.data.name')}
          value={values.name}
          onChange={(value) => {
            setField('name', value);
          }}
          error={error('name')}
          autoComplete="off"
        />
        <DiningField
          id="dining-data-start"
          label={t('dining.calendar.data.startDate')}
          type="date"
          value={values.startDate}
          onChange={(value) => {
            setField('startDate', value);
          }}
          error={error('startDate')}
        />
        <DiningField
          id="dining-data-end"
          label={t('dining.calendar.data.endDate')}
          type="date"
          value={values.endDate}
          onChange={(value) => {
            setField('endDate', value);
          }}
          error={error('endDate')}
        />
        {dropped > 0 && (
          <p className="text-body-secondary">
            {t('dining.calendar.data.closedDaysDropped', { count: dropped })}
          </p>
        )}
        <Button type="submit" variant="primary" disabled={!changed || saving}>
          {saving ? t('dining.calendar.data.submitting') : t('dining.calendar.data.submit')}
        </Button>
      </Form>
      <SectionAlert message={message} />
    </section>
  );
}

/**
 * Un calendario del comedor (US-COMEDOR-1): cuelga de `AuthenticatedLayout` y de `RequireRole` con el rol
 * `ADMIN` (la guarda de la interfaz es una comodidad: decide el backend). Pide el calendario una sola vez
 * aunque `StrictMode` ejecute el efecto dos veces, con «Reintentar» si falla y la vista «no existe» ante un
 * `404`. Muestra su estado como texto («Vigente» o «Archivado»); un vigente ofrece los días sin comedor, el
 * precio, los datos y archivar, y un archivado se ve igual pero sin ningún control de edición. Un
 * `409 DINING_CALENDAR_ARCHIVED` en cualquier escritura vuelve a pedir el calendario y avisa. Archivar abre un
 * diálogo de confirmación y, hecho, lleva al comedor con el aviso.
 */
export function DiningCalendarPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { authorizedFetch } = useSession();
  const { id = '' } = useParams();
  const [state, setState] = useState<PageState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [conflict, setConflict] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const mounted = useRef(false);
  const requestedAttempt = useRef<string | undefined>(undefined);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [today] = useState(() => madridToday());
  const createdName = createdNameFrom(location.state);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    const key = `${id}:${String(attempt)}`;
    if (requestedAttempt.current === key) {
      return;
    }
    requestedAttempt.current = key;
    void diningCalendarsService.get(authorizedFetch, id).then((outcome) => {
      if (!mounted.current) {
        return;
      }
      switch (outcome.status) {
        case 'loaded':
          setState({ status: 'loaded', calendar: outcome.calendar });
          break;
        case 'notFound':
          setState({ status: 'notFound' });
          break;
        case 'unauthenticated':
          // `AuthenticatedLayout` ya lleva a /login al quedar la sesión sin validez.
          break;
        case 'forbidden':
        case 'unavailable':
          setState({ status: 'error' });
          break;
      }
    });
  }, [attempt, authorizedFetch, id]);

  function reload() {
    setState({ status: 'loading' });
    setAttempt((current) => current + 1);
  }

  /** Vuelve a pedir el calendario sin pasar por «Cargando…», para que el diálogo de archivar siga abierto. */
  async function refreshCalendar() {
    const outcome = await diningCalendarsService.get(authorizedFetch, id);
    if (!mounted.current) {
      return;
    }
    if (outcome.status === 'loaded') {
      setState({ status: 'loaded', calendar: outcome.calendar });
    } else if (outcome.status === 'notFound') {
      setArchiving(false);
      setState({ status: 'notFound' });
    }
  }

  function handleConflict(kind: 'archived' | 'notFound') {
    if (kind === 'notFound') {
      setState({ status: 'notFound' });
      return;
    }
    // Se archivó mientras se editaba: se vuelve a pedir y se avisa.
    setConflict(true);
    reload();
  }

  const language = i18n.language;
  const calendar = state.status === 'loaded' ? state.calendar : undefined;
  const archived = calendar !== undefined && calendar.archivedAt !== null;

  return (
    <Container
      as="main"
      fluid="xxl"
      className="py-4 py-lg-5 px-3 px-lg-4"
      data-testid="dining-calendar-page"
    >
      {state.status === 'loading' && (
        <div role="status" className="d-flex align-items-center gap-2">
          <Spinner animation="border" size="sm" aria-hidden="true" />
          <span>{t('dining.loading')}</span>
        </div>
      )}

      {state.status === 'error' && (
        <Alert variant="danger" role="alert">
          <p className="mb-2">{t('dining.loadError')}</p>
          <Button variant="outline-danger" size="sm" onClick={reload}>
            {t('dining.retry')}
          </Button>
        </Alert>
      )}

      {state.status === 'notFound' && (
        <div>
          <h1 tabIndex={-1} ref={titleRef}>
            {t('dining.title')}
          </h1>
          <p>{t('dining.notFound')}</p>
          <Link to="/comedor">{t('dining.backToDining')}</Link>
        </div>
      )}

      {calendar && (
        <>
          <PageHeader
            eyebrow={t('dining.calendar.eyebrow')}
            title={calendar.name}
            titleId="dining-calendar-title"
            titleRef={titleRef}
            description={t('dining.calendar.period', {
              start: formatIsoDate(calendar.startDate, language),
              end: formatIsoDate(calendar.endDate, language),
            })}
            actions={
              <div className="d-flex flex-wrap align-items-center gap-2">
                <Link
                  className="btn btn-outline-primary btn-sm"
                  to={`/comedor/calendarios/${calendar.id}/informe`}
                >
                  {t('dining.report.link')}
                </Link>
                <Badge bg={archived ? 'secondary' : 'success'} className="fs-6">
                  {archived ? t('dining.status.archived') : t('dining.status.active')}
                </Badge>
              </div>
            }
          />

          {createdName !== undefined && (
            <Alert variant="success" role="status">
              {t('dining.notice.created', {
                name: createdName,
                interpolation: { escapeValue: false },
              })}
            </Alert>
          )}
          {conflict && (
            <Alert variant="warning" role="status" dismissible={false}>
              {t('dining.calendar.archivedConflict')}
            </Alert>
          )}
          {archived && (
            <Alert variant="info" role="status">
              {t('dining.calendar.archivedBanner')}
            </Alert>
          )}

          <div className="d-grid gap-4">
            <DaysSection
              key={`${calendar.startDate}|${calendar.endDate}`}
              calendar={calendar}
              today={today}
              onCalendar={(next) => {
                setState({ status: 'loaded', calendar: next });
              }}
              onConflict={handleConflict}
            />
            <PriceSection
              calendar={calendar}
              today={today}
              onCalendar={(next) => {
                setState({ status: 'loaded', calendar: next });
              }}
              onConflict={handleConflict}
            />
            {!archived && (
              <>
                <DataSection
                  key={`data-${String(attempt)}`}
                  calendar={calendar}
                  today={today}
                  onCalendar={(next) => {
                    setState({ status: 'loaded', calendar: next });
                  }}
                  onConflict={handleConflict}
                />
                <section aria-labelledby="dining-archive-title" className="cs-card">
                  <h2 id="dining-archive-title" className="h4">
                    {t('dining.calendar.archive.title')}
                  </h2>
                  <p className="text-body-secondary">{t('dining.calendar.archive.intro')}</p>
                  <Button
                    variant="outline-danger"
                    onClick={() => {
                      setArchiving(true);
                    }}
                  >
                    {t('dining.calendar.archive.button')}
                  </Button>
                </section>
              </>
            )}
          </div>

          <ArchiveDiningCalendarModal
            calendar={
              archiving
                ? {
                    id: calendar.id,
                    name: calendar.name,
                    daysWithoutList: calendar.daysWithoutList,
                  }
                : null
            }
            onArchived={(done) => {
              void navigate('/comedor', { replace: true, state: { diningArchived: done.name } });
            }}
            onConflict={() => {
              setArchiving(false);
              handleConflict('archived');
            }}
            onDaysChanged={() => {
              void refreshCalendar();
            }}
            onCancel={() => {
              setArchiving(false);
            }}
          />
        </>
      )}
    </Container>
  );
}
