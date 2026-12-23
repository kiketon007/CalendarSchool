import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import es from '../i18n/es.json';
import i18n from '../i18n/i18n';
import { diningReportsService } from '../services/diningReportsService';
import { sessionService } from '../services/sessionService';
import { SessionProvider } from '../session/SessionProvider';
import { ACTIVE_ID, CLASS_A_ID, classMonthOf, sessionOf } from '../testSupport/dining';
import { wcagViolations } from '../testSupport/wcag';
import { downloadFile } from '../utils/download';
import { SUBJECT_COLOR_STYLES } from '../utils/subjectColors';
import { SUBJECT_COLORS } from '../utils/subjectOptions';
import { DiningClassMonthCard, DiningClassMonthRow } from './DiningClassMonthAttendance';

vi.mock('../utils/download', () => ({ downloadFile: vi.fn() }));

const texts = es.dining.report.classMonth;
const NAME = '1º Primaria A';

const row = {
  classId: CLASS_A_ID,
  className: 'A',
  courseName: '1º Primaria',
  attendees: 5,
  costCents: 3500,
};

const euros = (cents: number) => `${String(cents / 100)} €`;

describe('DiningClassMonthAttendance', () => {
  let refresh: MockInstance<typeof sessionService.refresh>;
  let getClassMonth: MockInstance<typeof diningReportsService.getClassMonth>;

  beforeEach(() => {
    refresh = vi.spyOn(sessionService, 'refresh');
    refresh.mockResolvedValue({ status: 'authenticated', data: sessionOf('ADMIN') });
    getClassMonth = vi.spyOn(diningReportsService, 'getClassMonth');
    getClassMonth.mockResolvedValue({ status: 'loaded', classMonth: classMonthOf() });
    vi.mocked(downloadFile).mockReset();
  });

  afterEach(async () => {
    refresh.mockRestore();
    getClassMonth.mockRestore();
    await i18n.changeLanguage('es');
  });

  function renderRow() {
    return render(
      <MemoryRouter>
        <SessionProvider>
          <table>
            <tbody>
              <DiningClassMonthRow calendarId={ACTIVE_ID} month="2026-11" row={row} euros={euros} />
            </tbody>
          </table>
        </SessionProvider>
      </MemoryRouter>,
    );
  }

  function renderCard() {
    return render(
      <MemoryRouter>
        <SessionProvider>
          <ul>
            <DiningClassMonthCard calendarId={ACTIVE_ID} month="2026-11" row={row} euros={euros} />
          </ul>
        </SessionProvider>
      </MemoryRouter>,
    );
  }

  const toggle = async () => screen.findByRole('button', { name: `Ver la asistencia de ${NAME}` });

  const gridRow = (name: string) =>
    screen.getByRole('rowheader', { name: new RegExp(name, 'u') }).closest('tr') as HTMLElement;

  it('is folded at first, without asking for anything, with an accessible button of at least 44 px', async () => {
    renderRow();

    const button = await toggle();
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveAttribute('aria-controls');
    expect(button).toHaveStyle({ minHeight: '2.75rem' });
    expect(getClassMonth).not.toHaveBeenCalled();
    expect(screen.getByRole('rowheader', { name: '1º Primaria · A' })).toBeInTheDocument();
    expect(screen.getByText('35 €')).toBeInTheDocument();
  });

  it('asks once for the month when it is expanded, and not again when it is folded and expanded', async () => {
    renderRow();
    const user = userEvent.setup();

    await user.click(await toggle());

    expect(getClassMonth).toHaveBeenCalledWith(
      expect.any(Function),
      ACTIVE_ID,
      CLASS_A_ID,
      '2026-11',
    );
    expect(
      await screen.findByRole('table', {
        name: '1º Primaria · A: asistencia de noviembre de 2026',
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `Ver la asistencia de ${NAME}` })).toHaveAttribute(
      'aria-expanded',
      'true',
    );

    await user.click(await toggle());
    expect(screen.getByRole('button', { name: `Ver la asistencia de ${NAME}` })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await user.click(await toggle());
    expect(getClassMonth).toHaveBeenCalledTimes(1);
  });

  it('shows a status while loading', async () => {
    getClassMonth.mockReturnValue(new Promise(() => undefined));
    renderRow();

    await userEvent.setup().click(await toggle());

    expect(await screen.findByRole('status')).toHaveTextContent(texts.loading);
  });

  it('draws one column per day with its number and the marks of the days without a list, pending or before the class', async () => {
    renderRow();

    await userEvent.setup().click(await toggle());

    const table = await screen.findByRole('table', { name: /asistencia de noviembre/u });
    const headers = within(table).getAllByRole('columnheader');
    // Alumno, 6 días y «Días».
    expect(headers).toHaveLength(8);
    expect(headers[0]).toHaveTextContent(texts.student);
    expect(headers.at(-1)).toHaveTextContent(texts.daysColumn);
    expect(headers[1]).toHaveTextContent(texts.notExpectedFull);
    expect(headers[2]).not.toHaveTextContent(/sin lista|pendiente|existía/iu);
    expect(headers[4]).toHaveTextContent(texts.noListFull);
    expect(headers[5]).toHaveTextContent(texts.pendingFull);
    expect(headers[1]).toHaveTextContent('—');
    expect(headers[4]).toHaveTextContent(texts.noListMark);
    expect(headers[5]).toHaveTextContent(texts.pendingMark);
    // La leyenda explica las tres marcas.
    expect(screen.getByText(texts.legend)).toBeInTheDocument();
  });

  it('marks with «Asistió» only the days each student ate, and sorts them as the server does', async () => {
    renderRow();

    await userEvent.setup().click(await toggle());

    await screen.findByRole('table', { name: /asistencia de noviembre/u });
    const luis = gridRow('Abad, Luis');
    expect(within(luis).getAllByText(texts.attended)).toHaveLength(2);
    const names = screen
      .getAllByRole('rowheader')
      .map((header) => header.textContent)
      .filter((text) => /Abad|García|borrado|Asistentes/u.test(text));
    expect(names[0]).toContain('Abad, Luis');
    expect(names[1]).toContain('García López, Ana');
    expect(names[2]).toContain(es.dining.report.classList.deleted);
  });

  it('writes the meal type as text under the name and colors only the name and the marked days', async () => {
    renderRow();

    await userEvent.setup().click(await toggle());

    await screen.findByRole('table', { name: /asistencia de noviembre/u });
    const ana = gridRow('García López, Ana');
    expect(within(ana).getByText('Sin gluten')).toBeInTheDocument();
    const colored = {
      backgroundColor: SUBJECT_COLOR_STYLES.orange.background,
      color: SUBJECT_COLOR_STYLES.orange.text,
    };
    expect(within(ana).getByRole('rowheader')).toHaveStyle(colored);
    // Días: 6, 9, 10, 11, 12 y 13 de noviembre y el total; Ana comió el 9 y el 10.
    const cells = within(ana).getAllByRole('cell');
    expect(cells).toHaveLength(7);
    for (const index of [1, 2]) {
      expect(cells[index]).toHaveStyle(colored);
      expect(within(cells[index] as HTMLElement).getByText(texts.attended)).toBeInTheDocument();
    }
    for (const index of [0, 3, 4, 5, 6]) {
      expect(cells[index]?.getAttribute('style')).toBeNull();
    }
  });

  it('gives no color to a student without a meal type or to a deleted one', async () => {
    renderRow();

    await userEvent.setup().click(await toggle());

    await screen.findByRole('table', { name: /asistencia de noviembre/u });
    for (const name of ['Abad, Luis', 'Alumno borrado']) {
      const student = gridRow(name);
      expect(student.querySelector('[style*="background-color"]')).toBeNull();
    }
  });

  it('totals the days of each student and the attendees of each day, and the total of the class', async () => {
    renderRow();

    await userEvent.setup().click(await toggle());

    await screen.findByRole('table', { name: /asistencia de noviembre/u });
    const cellsOf = (name: string) =>
      within(gridRow(name))
        .getAllByRole('cell')
        .map((cell) => cell.textContent?.replace(texts.attended, 'x').trim());
    expect(cellsOf('Abad, Luis').at(-1)).toBe('2');
    expect(cellsOf('García López, Ana').at(-1)).toBe('2');
    expect(cellsOf('Alumno borrado').at(-1)).toBe('1');
    // La fila de totales: solo cuentan los días con lista; el último es el total de la clase.
    expect(cellsOf(texts.attendeesRow)).toEqual(['', '3', '2', '', '', '', '5']);
  });

  it('says nobody ate when the class has no attendees, instead of the table', async () => {
    getClassMonth.mockResolvedValue({
      status: 'loaded',
      classMonth: classMonthOf({ attendees: 0, students: [] }),
    });
    renderRow();

    await userEvent.setup().click(await toggle());

    expect(await screen.findByText(texts.empty)).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: /asistencia de/u })).toBeNull();
  });

  it('shows an error with a retry inside the row and asks again', async () => {
    getClassMonth.mockResolvedValueOnce({ status: 'unavailable' });
    renderRow();
    const user = userEvent.setup();

    await user.click(await toggle());

    expect(await screen.findByRole('alert')).toHaveTextContent(texts.loadError);
    await user.click(screen.getByRole('button', { name: es.dining.report.retry }));
    expect(
      await screen.findByRole('table', { name: /asistencia de noviembre/u }),
    ).toBeInTheDocument();
    expect(getClassMonth).toHaveBeenCalledTimes(2);
  });

  describe('export to CSV', () => {
    const csvButton = () =>
      screen.getByRole('button', { name: `Exportar la asistencia de ${NAME} a CSV` });

    it('offers the button with the loaded grid, with the name of the class and at least 44 px', async () => {
      renderRow();
      expect(screen.queryByRole('button', { name: /a CSV/u })).toBeNull();

      await userEvent.setup().click(await toggle());
      await screen.findByRole('table', { name: /asistencia de noviembre/u });

      expect(csvButton()).toHaveTextContent(texts.exportCsv);
      expect(csvButton()).toHaveStyle({ minHeight: '2.75rem' });
    });

    it('downloads the file of the month without asking the server again', async () => {
      renderRow();
      const user = userEvent.setup();
      await user.click(await toggle());
      await screen.findByRole('table', { name: /asistencia de noviembre/u });

      await user.click(csvButton());

      expect(downloadFile).toHaveBeenCalledTimes(1);
      const file = vi.mocked(downloadFile).mock.calls[0]?.[0];
      expect(file?.fileName).toBe('asistencia-comedor-1o-primaria-a-2026-11.csv');
      expect(file?.mimeType).toBe('text/csv;charset=utf-8');
      expect(file?.content).toContain('"García López, Ana";Sin gluten;');
      expect(getClassMonth).toHaveBeenCalledTimes(1);
    });

    it('does not offer the button while loading, with an error or without attendees', async () => {
      getClassMonth.mockReturnValueOnce(new Promise(() => undefined));
      const { unmount } = renderRow();
      await userEvent.setup().click(await toggle());
      await screen.findByRole('status');
      expect(screen.queryByRole('button', { name: /a CSV/u })).toBeNull();
      unmount();

      getClassMonth.mockResolvedValueOnce({ status: 'unavailable' });
      const failed = renderRow();
      await userEvent.setup().click(await toggle());
      await screen.findByRole('alert');
      expect(screen.queryByRole('button', { name: /a CSV/u })).toBeNull();
      failed.unmount();

      getClassMonth.mockResolvedValueOnce({
        status: 'loaded',
        classMonth: classMonthOf({ attendees: 0, students: [] }),
      });
      renderRow();
      await userEvent.setup().click(await toggle());
      await screen.findByText(texts.empty);
      expect(screen.queryByRole('button', { name: /a CSV/u })).toBeNull();
    });

    it('is in English in English', async () => {
      await i18n.changeLanguage('en');
      renderRow();

      await userEvent
        .setup()
        .click(await screen.findByRole('button', { name: /View the attendance of/u }));
      await screen.findByRole('table', { name: /attendance in November/u });

      expect(
        screen.getByRole('button', { name: `Export the attendance of ${NAME} to CSV` }),
      ).toHaveTextContent('Export to CSV');
    });

    it('is also in the card variant', async () => {
      renderCard();
      const user = userEvent.setup();
      await user.click(await toggle());
      await screen.findByRole('table', { name: /asistencia de noviembre/u });

      await user.click(csvButton());

      expect(downloadFile).toHaveBeenCalledTimes(1);
    });
  });

  it('shows the texts in English', async () => {
    await i18n.changeLanguage('en');
    renderRow();

    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: /View the attendance of/u }));

    expect(
      await screen.findByRole('table', { name: '1º Primaria · A: attendance in November 2026' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /Days/u })).toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: /Attendees/u })).toBeInTheDocument();
  });

  it('works the same as a card on narrow screens', async () => {
    renderCard();
    const user = userEvent.setup();

    const button = await toggle();
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveAttribute('aria-controls');
    expect(screen.getByRole('heading', { name: '1º Primaria · A' })).toBeInTheDocument();
    expect(getClassMonth).not.toHaveBeenCalled();

    await user.click(button);

    expect(
      await screen.findByRole('table', { name: /asistencia de noviembre/u }),
    ).toBeInTheDocument();
    expect(getClassMonth).toHaveBeenCalledTimes(1);
  });

  describe('accessibility', () => {
    it('has no WCAG violations with the table open and a student of each of the 12 colors', async () => {
      const students = SUBJECT_COLORS.map((color, index) => ({
        studentId: `0192f5a0-0000-7000-8000-00000000c0${String(index).padStart(2, '0')}`,
        deleted: false,
        lastName: `Apellido ${String(index)}`,
        firstName: 'Nombre',
        mealType: { id: `mt-${color}`, name: `Tipo ${color}`, color },
        attendedDates: ['2026-11-09'],
      }));
      getClassMonth.mockResolvedValue({
        status: 'loaded',
        classMonth: classMonthOf({ attendees: 12, students }),
      });
      const { container } = renderRow();

      await userEvent.setup().click(await toggle());
      await screen.findByRole('table', { name: /asistencia de noviembre/u });

      expect(await wcagViolations(container)).toEqual([]);
    });

    it('has no WCAG violations in the card variant, folded and open', async () => {
      const { container } = renderCard();
      expect(await wcagViolations(container)).toEqual([]);

      await userEvent.setup().click(await toggle());
      await screen.findByRole('table', { name: /asistencia de noviembre/u });

      expect(await wcagViolations(container)).toEqual([]);
    });
  });
});
