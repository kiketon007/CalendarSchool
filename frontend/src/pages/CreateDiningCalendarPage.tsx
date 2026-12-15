import { useRef, useState, type FormEvent } from 'react';
import Alert from 'react-bootstrap/Alert';
import Button from 'react-bootstrap/Button';
import Container from 'react-bootstrap/Container';
import Form from 'react-bootstrap/Form';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { DiningField } from '../components/DiningField';
import { PageHeader } from '../components/PageHeader';
import { diningCalendarsService } from '../services/diningCalendarsService';
import { useSession } from '../session/SessionProvider';
import { diningFieldMessage } from '../utils/diningMessages';
import { madridToday, proposedPeriod } from '../utils/madridDate';
import {
  diningErrorsFromServer,
  priceCentsOf,
  validateDiningCalendar,
  type DiningCalendarErrors,
} from '../validation/diningCalendarValidation';

type Failure = 'none' | 'unavailable' | 'forbidden' | 'alreadyActive';

/** El orden de los campos, para llevar el foco al primero inválido. */
const FIELD_ORDER = ['name', 'startDate', 'endDate', 'price'] as const;
const FIELD_IDS = {
  name: 'dining-name',
  startDate: 'dining-start-date',
  endDate: 'dining-end-date',
  price: 'dining-price',
} as const;

/**
 * Crea el calendario vigente del comedor (US-COMEDOR-1): cuelga de `AuthenticatedLayout` y de `RequireRole` con
 * el rol `ADMIN` (la guarda de la interfaz es una comodidad: decide el backend). Propone el periodo y el nombre
 * según la fecha de hoy en Madrid, y el precio se escribe en euros con coma o punto. Valida como el servidor
 * con el foco en el primer campo inválido y una guarda síncrona contra el doble envío. Con el `201` va al
 * calendario con `replace` y el aviso en el estado de la navegación; un `409` de nombre marca el nombre y uno de
 * vigente explica que hay que archivar antes el actual, con un enlace al comedor; cualquier otro fallo muestra
 * un aviso general conservando lo escrito.
 */
export function CreateDiningCalendarPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { authorizedFetch } = useSession();

  // La propuesta se calcula una vez al montar: no cambia si el reloj cruza la medianoche mientras se escribe.
  const [initial] = useState(() => proposedPeriod(madridToday()));
  const [values, setValues] = useState({
    name: initial.name,
    startDate: initial.startDate,
    endDate: initial.endDate,
    price: '',
  });
  const [errors, setErrors] = useState<DiningCalendarErrors>({});
  const [failure, setFailure] = useState<Failure>('none');
  const [submitting, setSubmitting] = useState(false);
  // Guarda síncrona: dos envíos seguidos pueden llegar antes de que React repinte el botón.
  const submittingRef = useRef(false);

  function setField(field: keyof typeof values, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function focusFirst(found: DiningCalendarErrors) {
    const first = FIELD_ORDER.find((field) => found[field] !== undefined);
    if (first !== undefined) {
      document.getElementById(FIELD_IDS[first])?.focus();
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submittingRef.current) {
      return;
    }
    const found = validateDiningCalendar(values);
    setFailure('none');
    setErrors(found);
    const priceCents = priceCentsOf(values.price);
    if (Object.keys(found).length > 0 || priceCents === null) {
      focusFirst(found);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    const outcome = await diningCalendarsService.create(authorizedFetch, {
      name: values.name.normalize('NFC').trim().replace(/\s+/gu, ' '),
      startDate: values.startDate,
      endDate: values.endDate,
      priceCents,
    });
    submittingRef.current = false;
    setSubmitting(false);

    switch (outcome.status) {
      case 'created':
        void navigate(`/comedor/calendarios/${outcome.calendar.id}`, {
          replace: true,
          state: { diningCreated: outcome.calendar.name },
        });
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
      case 'alreadyActive':
        setFailure('alreadyActive');
        break;
      case 'forbidden':
        setFailure('forbidden');
        break;
      case 'unauthenticated':
        // `AuthenticatedLayout` ya lleva a /login al quedar la sesión sin validez.
        break;
      case 'unavailable':
        setFailure('unavailable');
        break;
    }
  }

  const message = (field: keyof DiningCalendarErrors) => {
    const code = errors[field];
    return code === undefined ? undefined : diningFieldMessage(t, field, code);
  };

  return (
    <Container
      as="main"
      fluid="xxl"
      className="py-4 py-lg-5 px-3 px-lg-4"
      data-testid="create-dining-calendar-page"
    >
      <PageHeader
        eyebrow={t('dining.form.createEyebrow')}
        title={t('dining.form.createTitle')}
        titleId="create-dining-title"
        description={t('dining.form.intro')}
      />

      <Form
        noValidate
        onSubmit={(event) => void submit(event)}
        className="cs-card"
        style={{ maxWidth: '40rem' }}
      >
        {failure !== 'none' && (
          <Alert variant="danger" role="alert">
            {failure === 'alreadyActive' ? (
              <>
                <p className="mb-2">{t('dining.form.errors.alreadyActive')}</p>
                <Link to="/comedor">{t('dining.form.errors.goToDining')}</Link>
              </>
            ) : (
              t(`dining.form.errors.${failure}`)
            )}
          </Alert>
        )}

        <DiningField
          id={FIELD_IDS.name}
          label={t('dining.form.name')}
          value={values.name}
          onChange={(value) => {
            setField('name', value);
          }}
          error={message('name')}
          autoComplete="off"
        />
        <DiningField
          id={FIELD_IDS.startDate}
          label={t('dining.form.startDate')}
          type="date"
          value={values.startDate}
          onChange={(value) => {
            setField('startDate', value);
          }}
          error={message('startDate')}
        />
        <DiningField
          id={FIELD_IDS.endDate}
          label={t('dining.form.endDate')}
          type="date"
          value={values.endDate}
          onChange={(value) => {
            setField('endDate', value);
          }}
          error={message('endDate')}
        />
        <DiningField
          id={FIELD_IDS.price}
          label={t('dining.form.price')}
          value={values.price}
          onChange={(value) => {
            setField('price', value);
          }}
          error={message('price')}
          help={t('dining.form.priceHelp')}
          inputMode="decimal"
          autoComplete="off"
        />

        <div className="d-flex flex-wrap gap-2">
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? t('dining.form.submitting') : t('dining.form.submit')}
          </Button>
          <Link className="btn btn-outline-secondary" to="/comedor">
            {t('dining.form.cancel')}
          </Link>
        </div>
      </Form>
    </Container>
  );
}
