import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { diningMonths } from '../utils/diningMonths';
import { addDays, isWeekend } from '../utils/isoDates';

interface DiningMonthGridProps {
  /** Inicio y fin del periodo (`AAAA-MM-DD`): solo sus días laborables se pueden pulsar. */
  startDate: string;
  endDate: string;
  /** Días laborables sin comedor. */
  closedDays: ReadonlySet<string>;
  /** Sin él (calendario archivado) los días son texto y no botones. */
  onToggle?: (date: string) => void;
}

/** Fecha `AAAA-MM-DD` como texto en el idioma: con la zona UTC, para que la hora local no la desplace. */
function formatterFor(language: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(language, { ...options, timeZone: 'UTC' });
}

/**
 * Cuadrícula de meses del periodo del comedor: una tabla por mes (con su `caption`) con las semanas de lunes a
 * domingo. Cada día laborable del periodo es un botón con `aria-pressed` (marcado = sin comedor) y su fecha
 * completa como nombre; los fines de semana y los días fuera del periodo son texto. El estado nunca depende
 * solo del color: un día sin comedor lleva una aspa y los fines de semana, un icono, además del texto oculto
 * para los lectores de pantalla. No guarda estado: recibe el conjunto y avisa de cada pulsación.
 */
export function DiningMonthGrid({
  startDate,
  endDate,
  closedDays,
  onToggle,
}: DiningMonthGridProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  const months = useMemo(() => diningMonths(startDate, endDate), [startDate, endDate]);

  const { monthLabel, fullDate, weekdayShort, weekdayLong } = useMemo(() => {
    const month = formatterFor(language, { month: 'long', year: 'numeric' });
    const full = formatterFor(language, { dateStyle: 'full' });
    const narrow = formatterFor(language, { weekday: 'narrow' });
    const long = formatterFor(language, { weekday: 'long' });
    // Una semana de referencia de lunes a domingo (2026-12-14 es lunes).
    const reference = Array.from({ length: 7 }, (_, index) => addDays('2026-12-14', index));
    return {
      monthLabel: (key: string) => month.format(new Date(`${key}-01T00:00:00Z`)),
      fullDate: (date: string) => full.format(new Date(`${date}T00:00:00Z`)),
      weekdayShort: reference.map((date) => narrow.format(new Date(`${date}T00:00:00Z`))),
      weekdayLong: reference.map((date) => long.format(new Date(`${date}T00:00:00Z`))),
    };
  }, [language]);

  function renderDay(date: string) {
    const dayNumber = String(Number(date.slice(8, 10)));
    if (date < startDate || date > endDate) {
      return (
        <span className="cs-dining-day cs-dining-muted">
          <span aria-hidden="true">{dayNumber}</span>
          <span className="visually-hidden">
            {fullDate(date)}. {t('dining.calendar.grid.outside')}
          </span>
        </span>
      );
    }
    if (isWeekend(date)) {
      return (
        <span className="cs-dining-day cs-dining-muted">
          <span aria-hidden="true">{dayNumber}</span>
          <span aria-hidden="true" className="cs-dining-glyph">
            ▫
          </span>
          <span className="visually-hidden">
            {fullDate(date)}. {t('dining.calendar.grid.weekend')}
          </span>
        </span>
      );
    }
    const closed = closedDays.has(date);
    if (onToggle === undefined) {
      return (
        <span className={`cs-dining-day ${closed ? 'bg-secondary text-white' : ''}`}>
          <span aria-hidden="true">{dayNumber}</span>
          {closed && (
            <span aria-hidden="true" className="cs-dining-glyph">
              ✕
            </span>
          )}
          <span className="visually-hidden">
            {fullDate(date)}.{' '}
            {closed ? t('dining.calendar.grid.closed') : t('dining.calendar.grid.open')}
          </span>
        </span>
      );
    }
    return (
      <button
        type="button"
        className={`cs-dining-day btn btn-sm ${closed ? 'btn-secondary' : 'btn-outline-primary'}`}
        aria-pressed={closed}
        aria-label={fullDate(date)}
        onClick={() => {
          onToggle(date);
        }}
      >
        <span aria-hidden="true">{dayNumber}</span>
        {closed && (
          <span aria-hidden="true" className="cs-dining-glyph">
            ✕
          </span>
        )}
      </button>
    );
  }

  return (
    <div className="cs-dining-months">
      {months.map(({ key, weeks }) => (
        <table key={key} className="cs-dining-month">
          <caption>{monthLabel(key)}</caption>
          <thead>
            <tr>
              {weekdayShort.map((short, index) => (
                <th key={weekdayLong[index]} scope="col">
                  <span aria-hidden="true">{short}</span>
                  <span className="visually-hidden">{weekdayLong[index]}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {weeks.map((week) => (
              <tr key={week.find((day) => day !== null)}>
                {week.map((date, index) => (
                  <td key={date ?? `empty-${String(index)}`}>
                    {date === null ? null : renderDay(date)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </div>
  );
}
