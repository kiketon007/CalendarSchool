import { useEffect, useMemo, useRef, useState } from 'react';
import Alert from 'react-bootstrap/Alert';
import Button from 'react-bootstrap/Button';
import Container from 'react-bootstrap/Container';
import Form from 'react-bootstrap/Form';
import Spinner from 'react-bootstrap/Spinner';
import Table from 'react-bootstrap/Table';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { DeleteProfessorModal, type ProfessorToDelete } from '../components/DeleteProfessorModal';
import { SearchIcon } from '../components/icons/SearchIcon';
import { ListSection } from '../components/ListSection';
import { PageHeader } from '../components/PageHeader';
import { Pagination } from '../components/Pagination';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { professorsService, type FreedClass, type Professor } from '../services/professorsService';
import { useSession } from '../session/SessionProvider';
import { paginate, pageCountOf } from '../utils/pagination';
import { matchesPersonSearch } from '../utils/personSearch';
import { subjectsTextOf } from '../utils/professorSubjects';

type ListState =
  { status: 'loading' } | { status: 'loaded'; professors: Professor[] } | { status: 'error' };

/** Punto de corte `md` de Bootstrap: desde aquí el listado es una tabla y por debajo, tarjetas. */
const WIDE_SCREEN = '(min-width: 768px)';
const TITLE_ID = 'professors-title';
const LIST_TITLE_ID = 'professors-list-title';
/** Profesores por página: la paginación se hace en el navegador sobre la lista completa del servicio. */
const PAGE_SIZE = 20;
/** Longitud máxima del texto de búsqueda. */
const SEARCH_MAX_LENGTH = 100;

/** Aviso que trae la navegación al llegar de crear o de editar un profesor. */
type Notice =
  { kind: 'created'; name: string } | { kind: 'updated'; name: string; replacedTutor?: string };

const isName = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

/**
 * Aviso del estado de la navegación: `{ professorCreated: <nombre> }` si llega de `CreateProfessorPage` o
 * `{ professorUpdated: <nombre>, replacedTutor?: <nombre> }` si llega de `EditProfessorPage`. Solo viaja
 * en el estado de la navegación (nunca en almacenamiento propio); acepta únicamente textos no vacíos y
 * descarta cualquier otra forma (también un `replacedTutor` sin `professorUpdated`).
 */
function noticeFrom(state: unknown): Notice | undefined {
  if (typeof state !== 'object' || state === null) {
    return undefined;
  }
  const { professorCreated, professorUpdated, replacedTutor } = state as Record<string, unknown>;
  if (isName(professorCreated)) {
    return { kind: 'created', name: professorCreated };
  }
  if (isName(professorUpdated)) {
    return {
      kind: 'updated',
      name: professorUpdated,
      ...(isName(replacedTutor) && { replacedTutor }),
    };
  }
  return undefined;
}

/** Aviso de la propia página tras borrar un profesor, o tras descubrir que ya no existía. */
type PageNotice =
  { kind: 'deleted'; name: string; freedClass: NonNullable<FreedClass> | null } | { kind: 'gone' };

/** Datos de un profesor ya preparados para pintar, iguales en la tabla y en las tarjetas. */
interface ProfessorRow {
  id: string;
  /** «Apellidos, Nombre»: el de la cabecera de la fila. */
  name: string;
  /** «Nombre Apellidos»: el del título del diálogo de borrado. */
  fullName: string;
  /** «Inglés: 1º Primaria A, 1º Primaria B · Lengua: 2º Primaria A», o «Sin asignaturas». */
  subjectsText: string;
  /** Sin asignaturas: se pinta con el color secundario del tema. */
  hasNoSubjects: boolean;
  tutorship: string;
  /** Sin tutoría: se pinta con el color secundario del tema. */
  hasNoTutorship: boolean;
  /** El texto del enlace a su disponibilidad, con el número de tramos si los tiene. */
  availability: string;
}

/**
 * Profesores del colegio (US09 y US10): cuelga de `AuthenticatedLayout` y la ven los dos roles. Sigue el
 * patrón de las páginas de listado (US-UI-LISTS): cabecera, avisos fuera del bloque y un `ListSection` con
 * el total en su cabecera y la búsqueda a la derecha. Pide la lista una sola vez aunque `StrictMode`
 * ejecute el efecto dos veces; si falla ofrece reintentarla, y si la sesión se perdió no hace nada, porque
 * el layout ya redirige. Muestra una tabla desde 768 px o una fila por profesor por debajo (solo una de
 * las dos), con la tutoría de cada uno. Respeta el orden del servicio («Apellidos, Nombre») y lo pagina en
 * el navegador, de 20 en 20: la página vive solo en el estado (se acota al pintar, para no dejar nunca una
 * página vacía) y al cambiarla la vista vuelve al título del bloque. La búsqueda (US11) filtra en el
 * navegador antes de paginar: cada cambio del texto vuelve a la primera página y, mientras hay texto, una
 * línea `role="status"` dice «Mostrando N de M» (o que no hay coincidencias, con «Limpiar búsqueda»).
 * Cada profesor lleva «Editar» (US12), su disponibilidad y «Borrar»; si se llega de crear o editar uno,
 * muestra un aviso con su nombre como texto plano.
 */
export function ProfessorsPage() {
  const { t } = useTranslation();
  const { authorizedFetch } = useSession();
  const notice = noticeFrom(useLocation().state);
  const isWide = useMediaQuery(WIDE_SCREEN);
  const [list, setList] = useState<ListState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [professorToDelete, setProfessorToDelete] = useState<ProfessorToDelete | null>(null);
  const [pageNotice, setPageNotice] = useState<PageNotice | undefined>(undefined);
  // Tras un borrado la fila del botón ya no existe: al cerrarse el diálogo el foco pasa al título.
  const focusTitleOnExit = useRef(false);
  // Para no actualizar nada tras desmontar (la respuesta puede llegar con la página ya cerrada).
  const mounted = useRef(false);
  // Intento ya pedido: en modo estricto el efecto se ejecuta dos veces, pero la lista se pide una.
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
    void professorsService.list(authorizedFetch).then((outcome) => {
      if (!mounted.current) {
        return;
      }
      switch (outcome.status) {
        case 'loaded':
          setList({ status: 'loaded', professors: outcome.professors });
          break;
        case 'unauthenticated':
          // `AuthenticatedLayout` ya lleva a /login al quedar la sesión sin validez.
          break;
        case 'unavailable':
          setList({ status: 'error' });
          break;
      }
    });
  }, [attempt, authorizedFetch]);

  const loadedProfessors = list.status === 'loaded' ? list.professors : undefined;
  const rows = useMemo<ProfessorRow[]>(
    () =>
      (loadedProfessors ?? [])
        .filter((professor) => matchesPersonSearch(professor, query))
        .map((professor) => ({
          id: professor.id,
          name: `${professor.lastName}, ${professor.firstName}`,
          fullName: `${professor.firstName} ${professor.lastName}`,
          subjectsText: subjectsTextOf(professor.subjects, t),
          hasNoSubjects: professor.subjects.length === 0,
          tutorship: professor.tutoredClass
            ? t('professors.tutorOf', {
                course: professor.tutoredClass.courseName,
                className: professor.tutoredClass.name,
              })
            : t('professors.noTutorship'),
          hasNoTutorship: professor.tutoredClass === null,
          availability:
            professor.unavailableCount > 0
              ? t('professors.availabilityCount', { count: professor.unavailableCount })
              : t('professors.availability'),
        })),
    [loadedProfessors, query, t],
  );
  const hasQuery = query.trim() !== '';

  const pageCount = pageCountOf(rows.length, PAGE_SIZE);
  const currentPage = Math.min(page, pageCount);
  const pageRows = useMemo(() => paginate(rows, currentPage, PAGE_SIZE), [rows, currentPage]);
  function changePage(next: number) {
    setPage(next);
    // Al cambiar de página la vista vuelve al principio del bloque (no el foco, que se queda en la paginación).
    document.getElementById(LIST_TITLE_ID)?.scrollIntoView({ block: 'start' });
  }

  function search(text: string) {
    setQuery(text);
    setPage(1);
  }

  function clearSearch() {
    search('');
    searchRef.current?.focus();
  }

  /** Destino de la edición del profesor: lo comparten el nombre y el enlace «Editar». */
  function editPath(row: ProfessorRow) {
    return `/profesores/${encodeURIComponent(row.id)}/editar`;
  }

  /** El nombre del profesor como enlace a su edición (US-UI-EDIT_b), para los dos roles; su nombre accesible es el nombre. */
  function nameLink(row: ProfessorRow) {
    return <Link to={editPath(row)}>{row.name}</Link>;
  }

  /** El enlace «Editar» de un profesor; su nombre accesible incluye el nombre del profesor. */
  function editLink(row: ProfessorRow) {
    return (
      <Link
        to={editPath(row)}
        className="btn btn-outline-primary btn-sm"
        aria-label={t('professors.editLabel', { name: row.name })}
      >
        {t('professors.editLink')}
      </Link>
    );
  }

  /** El enlace a la disponibilidad de un profesor (US-PROF-AVAIL); su nombre accesible incluye el del profesor. */
  function availabilityLink(row: ProfessorRow) {
    return (
      <Link
        to={`/profesores/${encodeURIComponent(row.id)}/disponibilidad`}
        className="btn btn-outline-secondary btn-sm"
        aria-label={t('professors.availabilityLabel', { name: row.name })}
      >
        {row.availability}
      </Link>
    );
  }

  function handleDeleted(deleted: ProfessorToDelete, freedClass: FreedClass) {
    setProfessorToDelete(null);
    setList((current) =>
      current.status === 'loaded'
        ? {
            status: 'loaded',
            professors: current.professors.filter(({ id }) => id !== deleted.id),
          }
        : current,
    );
    setPageNotice({ kind: 'deleted', name: deleted.name, freedClass });
    focusTitleOnExit.current = true;
  }

  function handleGone() {
    setProfessorToDelete(null);
    setPageNotice({ kind: 'gone' });
    focusTitleOnExit.current = true;
    retry();
  }

  function handleExited() {
    if (!focusTitleOnExit.current) {
      return;
    }
    focusTitleOnExit.current = false;
    // react-bootstrap suelta la captura de foco del diálogo justo después de `onExited`: si se enfoca
    // aquí mismo, su comprobación pendiente devuelve el foco al diálogo, que acaba de desaparecer. Se
    // espera un turno (en jsdom no hace falta, en el navegador sí).
    window.setTimeout(() => {
      titleRef.current?.focus();
    }, 0);
  }

  /** El botón «Borrar» de un profesor; su nombre accesible incluye el nombre del profesor. */
  function deleteButton(row: ProfessorRow) {
    return (
      <Button
        variant="outline-danger"
        size="sm"
        aria-label={t('professors.deleteLabel', { name: row.name })}
        onClick={() => {
          setProfessorToDelete({ id: row.id, name: row.fullName });
        }}
      >
        {t('professors.deleteButton')}
      </Button>
    );
  }

  function retry() {
    setList({ status: 'loading' });
    setAttempt((current) => current + 1);
  }

  return (
    <Container
      as="main"
      fluid="xxl"
      className="py-4 py-lg-5 px-3 px-lg-4"
      data-testid="professors-page"
    >
      <PageHeader
        eyebrow={t('professors.eyebrow')}
        title={t('professors.title')}
        titleId={TITLE_ID}
        titleRef={titleRef}
        description={t('professors.description')}
        actions={
          <div className="d-flex flex-wrap gap-2">
            <Link to="/profesores/resumen" className="btn btn-outline-primary">
              {t('professors.summaryLink')}
            </Link>
            <Link to="/profesores/nuevo" className="btn btn-primary">
              {t('professors.create')}
            </Link>
          </div>
        }
      />

      {pageNotice?.kind === 'deleted' && (
        <Alert variant="success" role="status">
          {pageNotice.freedClass === null
            ? t('professors.delete.deleted', { name: pageNotice.name })
            : t('professors.delete.deletedFreeing', {
                name: pageNotice.name,
                course: pageNotice.freedClass.courseName,
                className: pageNotice.freedClass.name,
              })}
        </Alert>
      )}

      {pageNotice?.kind === 'gone' && (
        <Alert variant="info" role="status">
          {t('professors.delete.gone')}
        </Alert>
      )}

      {pageNotice === undefined && notice !== undefined && (
        // Un `Alert` lleva `role="alert"` por defecto: es un aviso informativo, no un error.
        <Alert variant="success" role="status">
          {notice.kind === 'created'
            ? t('professors.created', { name: notice.name })
            : notice.replacedTutor === undefined
              ? t('professors.updated', { name: notice.name })
              : t('professors.updatedReplacing', {
                  name: notice.name,
                  tutor: notice.replacedTutor,
                })}
        </Alert>
      )}

      <ListSection
        title={t('professors.listTitle')}
        titleId={LIST_TITLE_ID}
        count={
          loadedProfessors !== undefined && loadedProfessors.length > 0
            ? t('professors.count', { count: loadedProfessors.length })
            : undefined
        }
        toolbar={
          loadedProfessors !== undefined && loadedProfessors.length > 0 ? (
            <Form.Group className="cs-search" controlId="professor-search">
              <Form.Label visuallyHidden>{t('professors.search.label')}</Form.Label>
              <SearchIcon className="cs-search-icon" />
              <Form.Control
                ref={searchRef}
                type="search"
                autoComplete="off"
                maxLength={SEARCH_MAX_LENGTH}
                placeholder={t('professors.search.label')}
                value={query}
                onChange={(event) => {
                  search(event.target.value);
                }}
              />
            </Form.Group>
          ) : undefined
        }
      >
        {list.status === 'loading' && (
          <div role="status" className="d-flex align-items-center gap-2">
            <Spinner animation="border" size="sm" aria-hidden="true" />
            <span>{t('professors.loading')}</span>
          </div>
        )}

        {list.status === 'error' && (
          <Alert variant="danger" role="alert" className="d-flex align-items-center gap-3">
            <span>{t('professors.loadError')}</span>
            <Button variant="outline-danger" size="sm" onClick={retry}>
              {t('professors.retry')}
            </Button>
          </Alert>
        )}

        {loadedProfessors?.length === 0 && (
          <div>
            <p className="fs-5 mb-1">{t('professors.empty')}</p>
            <p className="text-body-secondary">{t('professors.emptyHint')}</p>
          </div>
        )}

        {loadedProfessors !== undefined && loadedProfessors.length > 0 && (
          <>
            {hasQuery && (
              <p data-testid="professors-count" role="status" className="text-body-secondary">
                {rows.length > 0
                  ? t('professors.search.results', {
                      shown: rows.length,
                      total: loadedProfessors.length,
                    })
                  : t('professors.search.noResults', { query: query.trim() })}
              </p>
            )}

            {rows.length === 0 && (
              <Button variant="outline-secondary" onClick={clearSearch}>
                {t('professors.search.clear')}
              </Button>
            )}

            {rows.length > 0 && isWide && (
              <Table hover aria-labelledby={LIST_TITLE_ID}>
                <thead>
                  <tr>
                    <th scope="col">{t('professors.fields.name')}</th>
                    <th scope="col">{t('professors.fields.subjects')}</th>
                    <th scope="col">{t('professors.fields.tutorship')}</th>
                    <th scope="col">{t('professors.actions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((row) => (
                    <tr key={row.id}>
                      <th scope="row" className="text-break">
                        {nameLink(row)}
                      </th>
                      <td className={row.hasNoSubjects ? 'text-body-secondary' : 'text-break'}>
                        {row.subjectsText}
                      </td>
                      <td className={row.hasNoTutorship ? 'text-body-secondary' : undefined}>
                        {row.tutorship}
                      </td>
                      <td>
                        <div className="d-flex flex-wrap gap-2">
                          {editLink(row)}
                          {availabilityLink(row)}
                          {deleteButton(row)}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}

            {rows.length > 0 && !isWide && (
              <ul aria-labelledby={LIST_TITLE_ID} className="list-unstyled mb-0">
                {pageRows.map((row) => (
                  <li key={row.id} className="cs-list-item">
                    <h3 className="h5 text-break">{nameLink(row)}</h3>
                    <dl className="mb-0">
                      <dt>{t('professors.fields.subjects')}</dt>
                      <dd className={row.hasNoSubjects ? 'text-body-secondary' : 'text-break'}>
                        {row.subjectsText}
                      </dd>
                      <dt>{t('professors.fields.tutorship')}</dt>
                      <dd className={row.hasNoTutorship ? 'mb-0 text-body-secondary' : 'mb-0'}>
                        {row.tutorship}
                      </dd>
                    </dl>
                    <div className="mt-3 d-flex flex-wrap gap-2">
                      {editLink(row)}
                      {availabilityLink(row)}
                      {deleteButton(row)}
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {rows.length > 0 && (
              <Pagination
                page={currentPage}
                pageCount={pageCount}
                onPageChange={changePage}
                label={t('professors.pagination')}
              />
            )}
          </>
        )}
      </ListSection>

      <DeleteProfessorModal
        professor={professorToDelete}
        onDeleted={handleDeleted}
        onGone={handleGone}
        onCancel={() => {
          setProfessorToDelete(null);
        }}
        onExited={handleExited}
      />
    </Container>
  );
}
