import { useEffect, useId, useRef, useState } from 'react';
import Alert from 'react-bootstrap/Alert';
import Badge from 'react-bootstrap/Badge';
import Button from 'react-bootstrap/Button';
import Spinner from 'react-bootstrap/Spinner';
import { useTranslation } from 'react-i18next';
import {
  diningReportsService,
  type DiningClassList,
  type DiningClassListStudent,
  type DiningReportDayClass,
} from '../services/diningReportsService';
import { useSession } from '../session/SessionProvider';
import { diningClassListFile } from '../utils/diningClassListExport';
import { downloadFile } from '../utils/download';
import { MealTypeChip } from './MealTypeChip';

type Load =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'loaded'; classList: DiningClassList };

export interface DiningClassStudentsProps {
  calendarId: string;
  calendarName: string;
  /** El día del informe (`AAAA-MM-DD`): una clase se vuelve a montar, plegada, al cambiar de día. */
  day: string;
  row: DiningReportDayClass;
  euros: (cents: number) => string;
}

function StudentItem({ student }: { student: DiningClassListStudent }) {
  const { t } = useTranslation();
  return (
    <li className="d-grid gap-1 border-top pt-2">
      <div className="d-flex flex-wrap align-items-center gap-2">
        <span className="fw-semibold text-break">
          {student.deleted
            ? t('dining.report.classList.deleted')
            : `${student.lastName ?? ''}, ${student.firstName ?? ''}`}
        </span>
        {student.mealType !== null && (
          <MealTypeChip
            id={`${student.studentId}-meal-type`}
            name={student.mealType.name}
            color={student.mealType.color}
          />
        )}
      </div>
      {student.observations !== null && (
        <span className="text-break" style={{ whiteSpace: 'pre-wrap' }}>
          {student.observations}
        </span>
      )}
      {student.added && (
        <span className="d-flex flex-wrap gap-1">
          <Badge bg="secondary">{t('dining.report.classList.added')}</Badge>
        </span>
      )}
    </li>
  );
}

/**
 * Una clase de «Clases del día» (US-COMEDOR-6): su nombre, el estado de su lista, sus asistentes y su coste, y, si
 * tiene lista, un botón que despliega sus alumnos. Los alumnos se piden al desplegar y una sola vez (plegar y volver
 * a desplegar no repite la petición; un fallo se reintenta con «Reintentar»); el estado es propio de la clase, así
 * que la página la identifica con una `key` de clase y día y al cambiar de día vuelve plegada. Solo el `ADMIN` llega
 * a esta pantalla: los nombres, el tipo de comida y las observaciones son datos de menores y no se guardan fuera de
 * este estado.
 */
export function DiningClassStudents({
  calendarId,
  calendarName,
  day,
  row,
  euros,
}: DiningClassStudentsProps) {
  const { t, i18n } = useTranslation();
  const { authorizedFetch } = useSession();
  const panelId = useId();
  const mounted = useRef(false);
  const [expanded, setExpanded] = useState(false);
  const [load, setLoad] = useState<Load>({ status: 'idle' });
  const name = `${row.courseName} ${row.className}`;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  function request() {
    setLoad({ status: 'loading' });
    void diningReportsService
      .getClassList(authorizedFetch, calendarId, row.classId, day)
      .then((outcome) => {
        if (!mounted.current) {
          return;
        }
        setLoad(
          outcome.status === 'loaded'
            ? { status: 'loaded', classList: outcome.classList }
            : { status: 'failed' },
        );
      });
  }

  function toggle() {
    const next = !expanded;
    setExpanded(next);
    if (next && load.status === 'idle') {
      request();
    }
  }

  return (
    <li className="d-flex flex-wrap align-items-center justify-content-between gap-2 border rounded p-2">
      <span className="text-break">
        {t('dining.report.tables.classOption', {
          course: row.courseName,
          class: row.className,
          interpolation: { escapeValue: false },
        })}
      </span>
      <span className="d-flex flex-wrap align-items-center gap-2">
        <span>
          <Badge bg={row.listed ? 'success' : 'danger'} className="me-2">
            {row.listed ? t('dining.report.day.listed') : t('dining.report.day.notListed')}
          </Badge>
          {row.attendees} · {euros(row.costCents)}
        </span>
        {row.listed && (
          <Button
            variant="outline-primary"
            size="sm"
            style={{ minHeight: '2.75rem' }}
            aria-expanded={expanded}
            aria-controls={panelId}
            aria-label={t('dining.report.classList.toggle', {
              name,
              interpolation: { escapeValue: false },
            })}
            onClick={toggle}
          >
            <span aria-hidden="true">{expanded ? '▾ ' : '▸ '}</span>
            {t('dining.report.classList.students')}
          </Button>
        )}
      </span>

      {row.listed && (
        <div id={panelId} hidden={!expanded} className="w-100">
          {load.status === 'loading' && (
            <div role="status" className="d-flex align-items-center gap-2">
              <Spinner animation="border" size="sm" aria-hidden="true" />
              <span>{t('dining.report.classList.loading')}</span>
            </div>
          )}
          {load.status === 'failed' && (
            <Alert variant="danger" role="alert" className="mb-0">
              <p className="mb-2">{t('dining.report.classList.loadError')}</p>
              <Button variant="outline-danger" size="sm" onClick={request}>
                {t('dining.report.retry')}
              </Button>
            </Alert>
          )}
          {load.status === 'loaded' && load.classList.attendees === 0 && (
            <p className="mb-0">{t('dining.report.classList.empty')}</p>
          )}
          {load.status === 'loaded' && load.classList.attendees > 0 && (
            <div className="d-grid gap-2">
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                <strong>
                  {t('dining.report.classList.count', { count: load.classList.attendees })}
                </strong>
                <Button
                  variant="outline-primary"
                  size="sm"
                  style={{ minHeight: '2.75rem' }}
                  aria-label={t('dining.report.classList.exportNamed', {
                    name,
                    interpolation: { escapeValue: false },
                  })}
                  onClick={() => {
                    downloadFile(
                      diningClassListFile(calendarName, load.classList, t, i18n.language),
                    );
                  }}
                >
                  {t('dining.report.classList.export')}
                </Button>
              </div>
              <ul
                className="list-unstyled d-grid gap-2 mb-0"
                aria-label={t('dining.report.classList.listLabel', {
                  name,
                  interpolation: { escapeValue: false },
                })}
              >
                {load.classList.students.map((student) => (
                  <StudentItem key={student.studentId} student={student} />
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </li>
  );
}
