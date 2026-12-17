import { useEffect, useRef, useState, type FormEvent } from 'react';
import Alert from 'react-bootstrap/Alert';
import Button from 'react-bootstrap/Button';
import Form from 'react-bootstrap/Form';
import Spinner from 'react-bootstrap/Spinner';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { coursesService, type Course } from '../services/coursesService';
import { diningAttendanceService, type DiningToday } from '../services/diningAttendanceService';
import { useSession } from '../session/SessionProvider';
import { initialClassId } from '../utils/defaultClass';
import { formatIsoDate } from '../utils/isoDates';
import { ListSection } from './ListSection';

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'loaded'; today: DiningToday; courses: Course[] };

/**
 * Sección «Pasar lista» de `/comedor`, para los dos roles: dice si hoy hay comedor (con el motivo si no), deja
 * elegir una clase, agrupadas por curso, y lleva a su panel. Pide el estado de hoy y los cursos una sola vez
 * (también con `StrictMode`), con «Reintentar» si falla. Nunca pide el calendario: el estado de hoy es todo lo
 * que sabe un `MEMBER`. Un `MEMBER` solo puede abrir el panel un día de comedor; un `ADMIN` también cuando hoy
 * no lo es, porque desde el panel corrige días pasados.
 */
export function DiningAttendanceSection() {
  const { t, i18n } = useTranslation();
  const { authorizedFetch, state: session } = useSession();
  const navigate = useNavigate();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  // `null` mientras la persona no elige una a mano: entonces vale la clase por defecto de su sesión.
  const [chosenClassId, setChosenClassId] = useState<string | null>(null);
  const mounted = useRef(false);
  const requestedAttempt = useRef<number | undefined>(undefined);

  const authenticated = session.status === 'authenticated';
  const isAdmin = session.status === 'authenticated' && session.data.user.role === 'ADMIN';
  const defaultClassId =
    session.status === 'authenticated' ? session.data.user.defaultClassId : null;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!authenticated || requestedAttempt.current === attempt) {
      return;
    }
    requestedAttempt.current = attempt;
    void (async () => {
      const [today, courses] = await Promise.all([
        diningAttendanceService.today(authorizedFetch),
        coursesService.list(authorizedFetch),
      ]);
      if (!mounted.current) {
        return;
      }
      if (today.status === 'unauthenticated' || courses.status === 'unauthenticated') {
        // `AuthenticatedLayout` ya lleva a /login al quedar la sesión sin validez.
        return;
      }
      if (today.status !== 'loaded' || courses.status !== 'loaded') {
        setState({ status: 'error' });
        return;
      }
      setState({ status: 'loaded', today: today.today, courses: courses.courses });
    })();
  }, [attempt, authenticated, authorizedFetch]);

  function retry() {
    setState({ status: 'loading' });
    setAttempt((current) => current + 1);
  }

  function open(event: FormEvent) {
    event.preventDefault();
    if (classId !== '') {
      void navigate(`/comedor/asistencia/${classId}`);
    }
  }

  const titleId = 'dining-attendance-title';
  const withClasses =
    state.status === 'loaded' ? state.courses.filter(({ classes }) => classes.length > 0) : [];
  // La clase por defecto solo vale si está entre las cargadas (puede haberse borrado con la sesión abierta);
  // elegir otra a mano no se guarda: al volver a montar la sección vuelve a salir la de la sesión.
  const classId =
    chosenClassId ??
    (state.status === 'loaded' ? initialClassId(state.courses, defaultClassId) : '');
  const canOpen = state.status === 'loaded' && (isAdmin || state.today.status === 'OPEN');

  return (
    <ListSection title={t('dining.attendance.section.title')} titleId={titleId} framed>
      {state.status === 'loading' && (
        <div role="status" className="d-flex align-items-center gap-2">
          <Spinner animation="border" size="sm" aria-hidden="true" />
          <span>{t('dining.attendance.section.loading')}</span>
        </div>
      )}

      {state.status === 'error' && (
        <Alert variant="danger" role="alert" className="mb-0">
          <p className="mb-2">{t('dining.attendance.section.loadError')}</p>
          <Button variant="outline-danger" size="sm" onClick={retry}>
            {t('dining.retry')}
          </Button>
        </Alert>
      )}

      {state.status === 'loaded' && (
        <div className="d-grid gap-3">
          <p className="mb-0" data-testid="dining-today-status">
            {state.today.status === 'OPEN'
              ? t('dining.attendance.section.open', {
                  date: formatIsoDate(state.today.date, i18n.language),
                })
              : t('dining.attendance.section.closed', {
                  reason: t(`dining.attendance.reasons.${state.today.status}`),
                })}
          </p>

          {state.today.status === 'OPEN' && (
            <p className="mb-0 fw-bold" data-testid="dining-today-attendees">
              {t('dining.attendance.section.attendees', { count: state.today.attendees })}
            </p>
          )}

          {withClasses.length === 0 ? (
            <div>
              <p className="mb-2">{t('dining.attendance.section.noClasses')}</p>
              {isAdmin && (
                <Link className="btn btn-outline-primary btn-sm" to="/cursos">
                  {t('dining.attendance.section.goToCourses')}
                </Link>
              )}
            </div>
          ) : (
            <Form onSubmit={open} className="d-flex flex-wrap align-items-end gap-3">
              <Form.Group controlId="dining-attendance-class">
                <Form.Label>{t('dining.attendance.section.classLabel')}</Form.Label>
                <Form.Select
                  value={classId}
                  onChange={(event) => {
                    setChosenClassId(event.target.value);
                  }}
                >
                  <option value="">{t('dining.attendance.section.classPlaceholder')}</option>
                  {withClasses.map((course) => (
                    <optgroup key={course.id} label={course.name}>
                      {course.classes.map((schoolClass) => (
                        <option key={schoolClass.id} value={schoolClass.id}>
                          {schoolClass.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </Form.Select>
              </Form.Group>
              <Button type="submit" disabled={classId === '' || !canOpen}>
                {t('dining.attendance.section.submit')}
              </Button>
            </Form>
          )}
        </div>
      )}
    </ListSection>
  );
}
