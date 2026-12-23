import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import Alert from 'react-bootstrap/Alert';
import Button from 'react-bootstrap/Button';
import Spinner from 'react-bootstrap/Spinner';
import { useTranslation } from 'react-i18next';
import {
  diningReportsService,
  type DiningClassMonth,
  type DiningClassMonthDay,
  type DiningClassMonthStudent,
  type DiningReportClass,
} from '../services/diningReportsService';
import { useSession } from '../session/SessionProvider';
import { diningClassMonthCsvFile } from '../utils/diningClassMonthCsv';
import { monthLabel } from '../utils/diningReportRanges';
import { downloadFile } from '../utils/download';
import { SUBJECT_COLOR_STYLES } from '../utils/subjectColors';

type Load =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'loaded'; classMonth: DiningClassMonth };

interface ClassMonthProps {
  calendarId: string;
  /** El mes del informe (`AAAA-MM`): la clase se vuelve a montar, plegada, al cambiar de mes. */
  month: string;
  row: DiningReportClass;
  euros: (cents: number) => string;
}

/**
 * El estado de una clase desplegable (US-COMEDOR-13): si está abierta y su asistencia del mes, que se pide al
 * desplegar y una sola vez (plegar y volver a desplegar no repite la petición; un fallo se reintenta). Lo
 * comparten la fila de la tabla y la tarjeta de las pantallas estrechas. Los nombres y los tipos de comida son
 * datos de menores y no se guardan fuera de este estado.
 */
function useClassMonth({ calendarId, month, row }: ClassMonthProps) {
  const { authorizedFetch } = useSession();
  const mounted = useRef(false);
  const [expanded, setExpanded] = useState(false);
  const [load, setLoad] = useState<Load>({ status: 'idle' });

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  function request() {
    setLoad({ status: 'loading' });
    void diningReportsService
      .getClassMonth(authorizedFetch, calendarId, row.classId, month)
      .then((outcome) => {
        if (!mounted.current) {
          return;
        }
        setLoad(
          outcome.status === 'loaded'
            ? { status: 'loaded', classMonth: outcome.classMonth }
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

  return { expanded, load, request, toggle };
}

/**
 * El estilo de las celdas de un alumno con tipo de comida que llevan color (su nombre y los días que comió): el
 * fondo y el texto de la paleta, que cumplen AA.
 */
function colorOf(student: DiningClassMonthStudent): CSSProperties | undefined {
  if (student.mealType === null) {
    return undefined;
  }
  const { background, text } = SUBJECT_COLOR_STYLES[student.mealType.color];
  return { backgroundColor: background, color: text };
}

function DayHeader({ day, language }: { day: DiningClassMonthDay; language: string }) {
  const { t } = useTranslation();
  const date = new Date(`${day.date}T00:00:00Z`);
  const number = date.getUTCDate();
  const initial = new Intl.DateTimeFormat(language, { weekday: 'narrow', timeZone: 'UTC' }).format(
    date,
  );
  const full = new Intl.DateTimeFormat(language, {
    weekday: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(date);
  const mark =
    day.status === 'NO_LIST'
      ? {
          short: t('dining.report.classMonth.noListMark'),
          long: t('dining.report.classMonth.noListFull'),
        }
      : day.status === 'PENDING'
        ? {
            short: t('dining.report.classMonth.pendingMark'),
            long: t('dining.report.classMonth.pendingFull'),
          }
        : day.status === 'NOT_EXPECTED'
          ? {
              short: t('dining.report.classMonth.notExpectedMark'),
              long: t('dining.report.classMonth.notExpectedFull'),
            }
          : null;
  return (
    <th scope="col" className="cs-month-grid-day">
      <span aria-hidden="true">
        {number}
        <span className="d-block small fw-normal">{initial}</span>
      </span>
      <span className="visually-hidden">{full}</span>
      {mark !== null && (
        <>
          <span aria-hidden="true" className="d-block small fw-normal">
            {mark.short}
          </span>
          <span className="visually-hidden">{mark.long}</span>
        </>
      )}
    </th>
  );
}

/**
 * La cuadrícula de asistencia de una clase en un mes: los días de comedor en columnas con su estado, los
 * alumnos en filas (la fila entera con el color de su tipo de comida, que también se escribe como texto) y los
 * totales de cada alumno y de cada día. Se desplaza en horizontal dentro de su contenedor con la columna de los
 * alumnos fija.
 */
function ClassMonthGrid({
  classMonth,
  month,
  name,
}: {
  classMonth: DiningClassMonth;
  month: string;
  name: string;
}) {
  const { t, i18n } = useTranslation();
  const captionId = useId();
  const language = i18n.language;
  const marks = classMonth.days.map((day) => day.date);
  const plainName = `${classMonth.courseName} ${classMonth.className}`;

  return (
    <>
      <div className="d-flex justify-content-end mb-2">
        <Button
          variant="outline-primary"
          size="sm"
          style={{ minHeight: '2.75rem' }}
          aria-label={t('dining.report.classMonth.exportCsvNamed', {
            name: plainName,
            interpolation: { escapeValue: false },
          })}
          onClick={() => {
            downloadFile(diningClassMonthCsvFile(classMonth, t));
          }}
        >
          {t('dining.report.classMonth.exportCsv')}
        </Button>
      </div>
      {/* Región desplazable con el teclado, nombrada por el título de la tabla. */}
      <div className="cs-month-grid" role="region" tabIndex={0} aria-labelledby={captionId}>
        <table className="mb-0">
          <caption id={captionId} className="text-start text-body">
            {t('dining.report.classMonth.caption', {
              name,
              month: monthLabel(month, language),
              interpolation: { escapeValue: false },
            })}
          </caption>
          <thead>
            <tr>
              <th scope="col" className="cs-month-grid-student">
                {t('dining.report.classMonth.student')}
              </th>
              {classMonth.days.map((day) => (
                <DayHeader key={day.date} day={day} language={language} />
              ))}
              <th scope="col">{t('dining.report.classMonth.daysColumn')}</th>
            </tr>
          </thead>
          <tbody>
            {classMonth.students.map((student) => {
              const style = colorOf(student);
              const attended = new Set(student.attendedDates);
              return (
                <tr key={student.studentId}>
                  <th scope="row" className="cs-month-grid-student text-break" style={style}>
                    {student.deleted
                      ? t('dining.report.classList.deleted')
                      : `${student.lastName ?? ''}, ${student.firstName ?? ''}`}
                    {student.mealType !== null && (
                      <span className="d-block small fw-normal">{student.mealType.name}</span>
                    )}
                  </th>
                  {marks.map((date) => (
                    <td key={date} style={attended.has(date) ? style : undefined}>
                      {attended.has(date) && (
                        <>
                          <span aria-hidden="true">x</span>
                          <span className="visually-hidden">
                            {t('dining.report.classMonth.attended')}
                          </span>
                        </>
                      )}
                    </td>
                  ))}
                  <td className="fw-semibold">{student.attendedDates.length}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className="cs-month-grid-student">
                {t('dining.report.classMonth.attendeesRow')}
              </th>
              {classMonth.days.map((day) => (
                <td key={day.date} className="fw-semibold">
                  {day.status === 'LISTED' ? day.attendees : ''}
                </td>
              ))}
              <td className="fw-semibold">{classMonth.attendees}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="small text-body-secondary mt-2 mb-0">{t('dining.report.classMonth.legend')}</p>
    </>
  );
}

function ClassMonthPanel({
  load,
  retry,
  month,
  name,
}: {
  load: Load;
  retry: () => void;
  month: string;
  name: string;
}) {
  const { t } = useTranslation();
  return (
    <>
      {load.status === 'loading' && (
        <div role="status" className="d-flex align-items-center gap-2">
          <Spinner animation="border" size="sm" aria-hidden="true" />
          <span>{t('dining.report.classMonth.loading')}</span>
        </div>
      )}
      {load.status === 'failed' && (
        <Alert variant="danger" role="alert" className="mb-0">
          <p className="mb-2">{t('dining.report.classMonth.loadError')}</p>
          <Button variant="outline-danger" size="sm" onClick={retry}>
            {t('dining.report.retry')}
          </Button>
        </Alert>
      )}
      {load.status === 'loaded' && load.classMonth.students.length === 0 && (
        <p className="mb-0">{t('dining.report.classMonth.empty')}</p>
      )}
      {load.status === 'loaded' && load.classMonth.students.length > 0 && (
        <ClassMonthGrid classMonth={load.classMonth} month={month} name={name} />
      )}
    </>
  );
}

function ToggleButton({
  expanded,
  panelId,
  name,
  onClick,
}: {
  expanded: boolean;
  panelId: string;
  name: string;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Button
      variant="outline-primary"
      size="sm"
      style={{ minHeight: '2.75rem' }}
      aria-expanded={expanded}
      aria-controls={panelId}
      aria-label={t('dining.report.classMonth.toggle', {
        name,
        interpolation: { escapeValue: false },
      })}
      onClick={onClick}
    >
      <span aria-hidden="true">{expanded ? '▾ ' : '▸ '}</span>
      {t('dining.report.classMonth.column')}
    </Button>
  );
}

/**
 * Una clase de la tabla «Clases» de la pestaña «Mes» (US-COMEDOR-13) en pantalla ancha: su nombre, sus asistentes
 * y su coste, un botón «Asistencia» y, debajo, una fila con su cuadrícula del mes. La página la identifica con
 * una `key` de clase y mes.
 */
export function DiningClassMonthRow(props: ClassMonthProps) {
  const { t } = useTranslation();
  const { row, euros, month } = props;
  const panelId = useId();
  const { expanded, load, request, toggle } = useClassMonth(props);
  const name = `${row.courseName} ${row.className}`;

  return (
    <>
      <tr>
        <th scope="row" className="text-break">
          {t('dining.report.tables.classOption', {
            course: row.courseName,
            class: row.className,
            interpolation: { escapeValue: false },
          })}
        </th>
        <td className="text-end">{row.attendees}</td>
        <td className="text-end">{euros(row.costCents)}</td>
        <td className="text-end">
          <ToggleButton expanded={expanded} panelId={panelId} name={name} onClick={toggle} />
        </td>
      </tr>
      <tr hidden={!expanded}>
        <td id={panelId} colSpan={4}>
          <ClassMonthPanel
            load={load}
            retry={request}
            month={month}
            name={`${row.courseName} · ${row.className}`}
          />
        </td>
      </tr>
    </>
  );
}

/** La misma clase como tarjeta, en pantallas estrechas. */
export function DiningClassMonthCard(props: ClassMonthProps) {
  const { t } = useTranslation();
  const { row, euros, month } = props;
  const panelId = useId();
  const { expanded, load, request, toggle } = useClassMonth(props);
  const name = `${row.courseName} ${row.className}`;

  return (
    <li className="border rounded p-2">
      <h3 className="h6 mb-1 text-break">
        {t('dining.report.tables.classOption', {
          course: row.courseName,
          class: row.className,
          interpolation: { escapeValue: false },
        })}
      </h3>
      <p className="mb-2">
        {t('dining.report.tables.attendees')}: {row.attendees} · {t('dining.report.tables.cost')}:{' '}
        {euros(row.costCents)}
      </p>
      <ToggleButton expanded={expanded} panelId={panelId} name={name} onClick={toggle} />
      <div id={panelId} hidden={!expanded} className="mt-2">
        <ClassMonthPanel
          load={load}
          retry={request}
          month={month}
          name={`${row.courseName} · ${row.className}`}
        />
      </div>
    </li>
  );
}
