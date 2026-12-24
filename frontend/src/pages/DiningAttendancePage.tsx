import { useEffect, useRef, useState, type FormEvent } from 'react';
import Alert from 'react-bootstrap/Alert';
import Badge from 'react-bootstrap/Badge';
import Button from 'react-bootstrap/Button';
import Container from 'react-bootstrap/Container';
import Form from 'react-bootstrap/Form';
import Spinner from 'react-bootstrap/Spinner';
import { useTranslation } from 'react-i18next';
import { Link, useParams, useSearchParams } from 'react-router';
import {
  AddedStudentMealType,
  type AddedStudentMealTypeStep,
} from '../components/AddedStudentMealType';
import { MealTypeChip } from '../components/MealTypeChip';
import { PageHeader } from '../components/PageHeader';
import { UnsavedChangesGuard } from '../components/UnsavedChangesGuard';
import {
  diningAttendanceService,
  type DiningAttendance,
  type DiningAttendanceOutcome,
} from '../services/diningAttendanceService';
import { useMealTypes } from '../hooks/useMealTypes';
import { useSession } from '../session/SessionProvider';
import { attendanceDiff, hasAttendanceChanges } from '../utils/attendanceDiff';
import { formatIsoDate, isRealDate } from '../utils/isoDates';
import type { MealTypeColor } from '../services/mealTypesService';

/** Identificador del chip del tipo de comida de un alumno: la casilla lo usa en `aria-describedby`. */
const mealTypeId = (studentId: string) => `attendance-${studentId}-meal-type`;

type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'notFound' }
  | { status: 'forbidden' }
  | { status: 'loaded'; attendance: DiningAttendance };

/**
 * Lo que la persona ha decidido sobre el tipo de comida de un alumno recién añadido (US-COMEDOR-19): si
 * mantiene o quiere cambiar el predeterminado que ya tiene, y el tipo que ha elegido en el desplegable.
 */
interface MealTypeChoice {
  decision?: 'keep' | 'change';
  selected?: string;
}

/** Lo que la persona ha hecho con el panel desde que se cargó. */
interface Edits {
  marks: Record<string, boolean>;
  additions: string[];
  removals: string[];
  mealTypeChoices: Record<string, MealTypeChoice>;
}

const NO_EDITS: Edits = { marks: {}, additions: [], removals: [], mealTypeChoices: {} };

/** Lo que se ofrece en la fila de un alumno añadido y el tipo que lleva su chip. */
interface MealTypeView {
  step: AddedStudentMealTypeStep | null;
  selected: string;
  allowNone: boolean;
  chip: { name: string; color: MealTypeColor } | null;
  /** El tipo que se envía al guardar, si cambia el de su ficha. */
  send: string | undefined;
}

/** El aviso que deja el último guardado o la última recarga. */
type Message = { kind: 'success' | 'error'; text: string } | undefined;

/** Hora de un instante en Madrid, `HH:MM`. */
function timeOf(instant: string, language: string): string {
  return new Intl.DateTimeFormat(language, {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Madrid',
  }).format(new Date(instant));
}

/**
 * Panel para pasar lista de una clase (US-COMEDOR-2): la pueden usar los dos roles. Pide el estado de hoy y el
 * panel una sola vez por clase y día (también con `StrictMode`), con «Reintentar». Un `ADMIN` elige el día (como
 * mucho hoy) con `?fecha=`; un `MEMBER` solo trabaja con hoy y el servidor le responde `403` con otro día.
 * Muestra a los alumnos con comedor, cada uno con su tipo de comida como un chip de color (la beca ya no se
 * muestra, US-COMEDOR-9), y los añadidos con su texto y un botón «Quitar». «Guardar la lista» envía solo los alumnos que han cambiado, con guarda síncrona contra el
 * doble envío; los cambios sin guardar avisan al salir de la página.
 */
export function DiningAttendancePage() {
  const { t, i18n } = useTranslation();
  const { authorizedFetch, state: session } = useSession();
  const { classId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [today, setToday] = useState<string | undefined>(undefined);
  const [edits, setEdits] = useState<Edits>(NO_EDITS);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<Message>(undefined);
  const [toAdd, setToAdd] = useState('');
  // Los tipos de comida solo se piden al añadir el primer alumno: los necesita el predeterminado y el desplegable.
  const [wantsMealTypes, setWantsMealTypes] = useState(false);
  const mealTypes = useMealTypes(wantsMealTypes);
  const mounted = useRef(false);
  const savingRef = useRef(false);
  const requested = useRef<string | undefined>(undefined);

  const isAdmin = session.status === 'authenticated' && session.data.user.role === 'ADMIN';
  const authenticated = session.status === 'authenticated';
  const requestedDate = searchParams.get('fecha');
  const validDate = requestedDate !== null && isRealDate(requestedDate) ? requestedDate : undefined;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  /** Aplica el resultado de pedir el panel y descarta lo que se estaba editando. */
  function apply(outcome: DiningAttendanceOutcome) {
    if (outcome.status === 'unauthenticated') {
      // `AuthenticatedLayout` ya lleva a /login al quedar la sesión sin validez.
      return;
    }
    setEdits(NO_EDITS);
    setToAdd('');
    switch (outcome.status) {
      case 'loaded':
        setLoad({ status: 'loaded', attendance: outcome.attendance });
        break;
      case 'notFound':
        setLoad({ status: 'notFound' });
        break;
      case 'forbidden':
        setLoad({ status: 'forbidden' });
        break;
      case 'unavailable':
        setLoad({ status: 'error' });
        break;
    }
  }

  useEffect(() => {
    const key = `${classId}|${validDate ?? ''}|${String(attempt)}`;
    if (!authenticated || requested.current === key) {
      return;
    }
    requested.current = key;
    void (async () => {
      const day = await diningAttendanceService.today(authorizedFetch);
      if (!mounted.current) {
        return;
      }
      if (day.status !== 'loaded') {
        apply(day.status === 'unauthenticated' ? day : { status: 'unavailable' });
        return;
      }
      setToday(day.today.date);
      const outcome = await diningAttendanceService.getPanel(
        authorizedFetch,
        classId,
        validDate ?? day.today.date,
      );
      if (mounted.current) {
        apply(outcome);
      }
    })();
  }, [attempt, authenticated, authorizedFetch, classId, validDate]);

  function reload() {
    setLoad({ status: 'loading' });
    setAttempt((current) => current + 1);
  }

  /**
   * Qué se ofrece sobre el tipo de comida de un alumno añadido en esta sesión (US-COMEDOR-19). Se deriva al pintar
   * de lo cargado y de lo que la persona ha decidido, así que vale aunque los tipos lleguen después:
   * - sin tipo: el desplegable, con el predeterminado elegido si lo hay;
   * - con el predeterminado: la pregunta, y el desplegable si pulsa «Cambiar»;
   * - con otro tipo, o sin predeterminado en el colegio: nada, como siempre.
   */
  function mealTypeViewOf(student: {
    id: string;
    mealType: { id: string; name: string; color: MealTypeColor } | null;
  }): MealTypeView {
    const base: MealTypeView = {
      step: null,
      selected: '',
      allowNone: true,
      chip: student.mealType,
      send: undefined,
    };
    if (!edits.additions.includes(student.id) || !wantsMealTypes) {
      return base;
    }
    const catalog = mealTypes.state;
    if (catalog.status === 'error') {
      return { ...base, step: 'error' };
    }
    if (catalog.status === 'loading') {
      return base;
    }
    const defaultId = catalog.mealTypes.find(({ isDefault }) => isDefault)?.id;
    const choice = edits.mealTypeChoices[student.id];
    let step: AddedStudentMealTypeStep | null = null;
    let selected = '';
    let allowNone = true;
    if (student.mealType === null) {
      step = 'choose';
      selected = choice?.selected ?? defaultId ?? '';
    } else if (student.mealType.id === defaultId) {
      if (choice?.decision === 'change') {
        step = 'choose';
        selected = choice.selected ?? student.mealType.id;
        allowNone = false;
      } else if (choice?.decision !== 'keep') {
        step = 'ask';
      }
    }
    const chosen = catalog.mealTypes.find(({ id }) => id === selected);
    return {
      step,
      selected,
      allowNone,
      chip: step === 'choose' ? (chosen ?? null) : student.mealType,
      send:
        step === 'choose' && selected !== '' && selected !== student.mealType?.id
          ? selected
          : undefined,
    };
  }

  async function save(attendance: DiningAttendance) {
    if (savingRef.current) {
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setMessage(undefined);
    const mealTypesToSend: Record<string, string> = {};
    for (const student of attendance.addableStudents) {
      const send = mealTypeViewOf(student).send;
      if (send !== undefined) {
        mealTypesToSend[student.id] = send;
      }
    }
    const outcome = await diningAttendanceService.save(
      authorizedFetch,
      classId,
      attendance.date,
      attendanceDiff(attendance, { ...edits, mealTypes: mealTypesToSend }),
    );
    savingRef.current = false;
    if (!mounted.current) {
      return;
    }
    setSaving(false);
    switch (outcome.status) {
      case 'saved':
        setEdits(NO_EDITS);
        setToAdd('');
        setLoad({ status: 'loaded', attendance: outcome.attendance });
        setMessage({ kind: 'success', text: t('dining.attendance.panel.savedNotice') });
        break;
      case 'notOpen':
        reload();
        setMessage({ kind: 'error', text: t('dining.attendance.panel.notOpenError') });
        break;
      case 'validationError':
        reload();
        setMessage({ kind: 'error', text: t('dining.attendance.panel.rejected') });
        break;
      case 'notFound':
        setLoad({ status: 'notFound' });
        break;
      case 'forbidden':
        setMessage({ kind: 'error', text: t('dining.attendance.panel.forbidden') });
        break;
      case 'unauthenticated':
        // `AuthenticatedLayout` ya lleva a /login al quedar la sesión sin validez.
        break;
      case 'unavailable':
        setMessage({ kind: 'error', text: t('dining.attendance.panel.saveError') });
        break;
    }
  }

  const loaded = load.status === 'loaded' ? load.attendance : undefined;
  const dirty = loaded !== undefined && hasAttendanceChanges(loaded, edits);
  const language = i18n.language;

  // Los alumnos que se ven: los de la lista menos los que se quitan, más los añadidos en esta sesión.
  const shown = loaded
    ? [
        ...loaded.students.filter(({ id }) => !edits.removals.includes(id)),
        ...edits.additions.flatMap((id) => {
          const added = loaded.addableStudents.find((student) => student.id === id);
          return added ? [{ ...added, attended: true, added: true }] : [];
        }),
      ]
    : [];
  const attendedOf = (id: string, loadedValue: boolean) => edits.marks[id] ?? loadedValue;
  const attendedCount = shown.filter(({ id, attended }) => attendedOf(id, attended)).length;
  const addable = loaded
    ? loaded.addableStudents.filter(({ id }) => !edits.additions.includes(id))
    : [];

  function mark(id: string, attended: boolean) {
    setMessage(undefined);
    setEdits((current) => ({ ...current, marks: { ...current.marks, [id]: attended } }));
  }

  function markAll() {
    setMessage(undefined);
    setEdits((current) => ({
      ...current,
      marks: { ...current.marks, ...Object.fromEntries(shown.map(({ id }) => [id, true])) },
    }));
  }

  function add(event: FormEvent) {
    event.preventDefault();
    if (toAdd === '') {
      return;
    }
    setMessage(undefined);
    setWantsMealTypes(true);
    setEdits((current) => ({
      ...current,
      additions: [...current.additions, toAdd],
      marks: { ...current.marks, [toAdd]: true },
    }));
    setToAdd('');
  }

  function remove(id: string, savedRow: boolean) {
    setMessage(undefined);
    setEdits((current) => {
      const { [id]: _discarded, ...mealTypeChoices } = current.mealTypeChoices;
      return {
        ...current,
        additions: current.additions.filter((other) => other !== id),
        removals: savedRow ? [...current.removals, id] : current.removals,
        mealTypeChoices,
      };
    });
  }

  function chooseMealType(id: string, choice: MealTypeChoice) {
    setMessage(undefined);
    setEdits((current) => ({
      ...current,
      mealTypeChoices: {
        ...current.mealTypeChoices,
        [id]: { ...current.mealTypeChoices[id], ...choice },
      },
    }));
  }

  function changeDay(day: string) {
    if (day === '') {
      return;
    }
    setMessage(undefined);
    setSearchParams({ fecha: day });
  }

  const dayLabel = loaded ? formatIsoDate(loaded.date, language) : '';

  return (
    <Container
      as="main"
      fluid="xxl"
      className="py-4 py-lg-5 px-3 px-lg-4"
      data-testid="dining-attendance-page"
    >
      <UnsavedChangesGuard when={dirty} />
      <PageHeader
        eyebrow={t('dining.attendance.panel.eyebrow')}
        title={
          loaded
            ? t('dining.attendance.panel.title', {
                course: loaded.course.name,
                class: loaded.class.name,
              })
            : t('dining.attendance.panel.eyebrow')
        }
        titleId="dining-attendance-title"
        description={loaded ? dayLabel : undefined}
      />

      <p>
        <Link to="/comedor">{t('dining.attendance.panel.backToDining')}</Link>
      </p>

      {(!authenticated || load.status === 'loading') && (
        <div role="status" className="d-flex align-items-center gap-2">
          <Spinner animation="border" size="sm" aria-hidden="true" />
          <span>{t('dining.attendance.panel.loading')}</span>
        </div>
      )}

      {load.status === 'error' && (
        <Alert variant="danger" role="alert">
          <p className="mb-2">{t('dining.attendance.panel.loadError')}</p>
          <Button variant="outline-danger" size="sm" onClick={reload}>
            {t('dining.attendance.panel.retry')}
          </Button>
        </Alert>
      )}

      {load.status === 'notFound' && (
        <Alert variant="warning" role="alert">
          {t('dining.attendance.panel.notFound')}
        </Alert>
      )}

      {load.status === 'forbidden' && (
        <Alert variant="warning" role="alert">
          <p className="mb-2">{t('dining.attendance.panel.forbidden')}</p>
          <Link to={`/comedor/asistencia/${classId}`}>{t('dining.attendance.panel.retry')}</Link>
        </Alert>
      )}

      {message && (
        <Alert
          variant={message.kind === 'success' ? 'success' : 'danger'}
          role={message.kind === 'success' ? 'status' : 'alert'}
        >
          {message.text}
        </Alert>
      )}

      {isAdmin && loaded && today !== undefined && (
        <Form.Group controlId="dining-attendance-day" className="mb-4">
          <Form.Label>{t('dining.attendance.panel.dayLabel')}</Form.Label>
          <Form.Control
            type="date"
            value={loaded.date}
            max={today}
            onChange={(event) => {
              changeDay(event.target.value);
            }}
            aria-describedby="dining-attendance-day-help"
            className="w-auto"
          />
          <Form.Text id="dining-attendance-day-help">
            {t('dining.attendance.panel.dayHelp')}
          </Form.Text>
        </Form.Group>
      )}

      {loaded && loaded.status !== 'OPEN' && (
        <Alert variant="info" role="status" data-testid="dining-attendance-closed">
          {t('dining.attendance.panel.closed', {
            reason: t(`dining.attendance.reasons.${loaded.status}`),
          })}
        </Alert>
      )}

      {loaded && loaded.status === 'OPEN' && (
        <section aria-labelledby="dining-attendance-students" className="cs-card p-3 p-lg-4">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
            <h2 id="dining-attendance-students" className="h4 mb-0">
              {t('dining.attendance.panel.studentsTitle')}
            </h2>
            <p className="mb-0 text-body-secondary" data-testid="dining-attendance-saved">
              {loaded.listSaved && loaded.savedAt !== null
                ? t('dining.attendance.panel.saved', { time: timeOf(loaded.savedAt, language) })
                : t('dining.attendance.panel.notSaved')}
            </p>
          </div>

          {shown.length === 0 ? (
            <p>{t('dining.attendance.panel.empty')}</p>
          ) : (
            <>
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                <p role="status" className="mb-0 fw-bold" data-testid="dining-attendance-count">
                  {t('dining.attendance.panel.count', {
                    attended: attendedCount,
                    count: shown.length,
                  })}
                </p>
                <Button variant="outline-primary" size="sm" onClick={markAll}>
                  {t('dining.attendance.panel.markAll')}
                </Button>
              </div>
              <ul className="list-unstyled d-grid gap-2 mb-4">
                {shown.map((student) => {
                  const name = `${student.firstName} ${student.lastName}`;
                  const savedRow = loaded.students.some(({ id }) => id === student.id);
                  const mealTypeView = mealTypeViewOf(student);
                  const chip = mealTypeView.chip;
                  return (
                    <li key={student.id} className="cs-attendance-row">
                      <Form.Check
                        type="checkbox"
                        id={`attendance-${student.id}`}
                        className="mb-0 flex-grow-1 text-break"
                        label={name}
                        aria-describedby={chip ? mealTypeId(student.id) : undefined}
                        checked={attendedOf(student.id, student.attended)}
                        onChange={(event) => {
                          mark(student.id, event.target.checked);
                        }}
                      />
                      {chip && (
                        <MealTypeChip
                          id={mealTypeId(student.id)}
                          name={chip.name}
                          color={chip.color}
                        />
                      )}
                      {student.added && (
                        <>
                          <Badge bg="info" text="dark">
                            {t('dining.attendance.panel.added')}
                          </Badge>
                          <Button
                            variant="outline-danger"
                            size="sm"
                            aria-label={t('dining.attendance.panel.removeNamed', { name })}
                            onClick={() => {
                              remove(student.id, savedRow);
                            }}
                          >
                            {t('dining.attendance.panel.remove')}
                          </Button>
                        </>
                      )}
                      {mealTypeView.step !== null && (
                        <AddedStudentMealType
                          studentId={student.id}
                          name={name}
                          step={mealTypeView.step}
                          typeName={student.mealType?.name ?? ''}
                          options={
                            mealTypes.state.status === 'loaded' ? mealTypes.state.mealTypes : []
                          }
                          selected={mealTypeView.selected}
                          allowNone={mealTypeView.allowNone}
                          onChange={() => {
                            chooseMealType(student.id, { decision: 'change' });
                          }}
                          onKeep={() => {
                            chooseMealType(student.id, { decision: 'keep' });
                          }}
                          onSelect={(mealTypeId) => {
                            chooseMealType(student.id, { selected: mealTypeId });
                          }}
                          onRetry={mealTypes.retry}
                        />
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {addable.length > 0 && (
            <Form onSubmit={add} className="mb-4" aria-labelledby="dining-attendance-add-title">
              <h3 id="dining-attendance-add-title" className="h6">
                {t('dining.attendance.panel.addTitle')}
              </h3>
              <p className="text-body-secondary small">{t('dining.attendance.panel.addHelp')}</p>
              <div className="d-flex flex-wrap align-items-end gap-3">
                <Form.Group controlId="dining-attendance-add">
                  <Form.Label>{t('dining.attendance.panel.addLabel')}</Form.Label>
                  <Form.Select
                    value={toAdd}
                    onChange={(event) => {
                      setToAdd(event.target.value);
                    }}
                  >
                    <option value="">{t('dining.attendance.panel.addPlaceholder')}</option>
                    {addable.map((student) => (
                      <option key={student.id} value={student.id}>
                        {`${student.firstName} ${student.lastName}`}
                      </option>
                    ))}
                  </Form.Select>
                </Form.Group>
                <Button type="submit" variant="outline-primary" disabled={toAdd === ''}>
                  {t('dining.attendance.panel.addSubmit')}
                </Button>
              </div>
            </Form>
          )}

          <Button
            onClick={() => void save(loaded)}
            disabled={saving || (!dirty && loaded.listSaved)}
          >
            {saving ? t('dining.attendance.panel.saving') : t('dining.attendance.panel.save')}
          </Button>
        </section>
      )}
    </Container>
  );
}
