import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import es from '../i18n/es.json';
import i18n from '../i18n/i18n';
import { diningReportsService } from '../services/diningReportsService';
import { sessionService } from '../services/sessionService';
import { SessionProvider } from '../session/SessionProvider';
import { ACTIVE_ID, CLASS_A_ID, classListOf, MEAL_TYPE_ID, sessionOf } from '../testSupport/dining';
import { wcagViolations } from '../testSupport/wcag';
import { downloadFile } from '../utils/download';
import { SUBJECT_COLORS } from '../utils/subjectOptions';
import { SUBJECT_COLOR_STYLES } from '../utils/subjectColors';
import { DiningClassStudents } from './DiningClassStudents';

vi.mock('../utils/download', () => ({ downloadFile: vi.fn() }));

const texts = es.dining.report;
const NAME = '1º Primaria A';

const row = {
  classId: CLASS_A_ID,
  className: 'A',
  courseName: '1º Primaria',
  listed: true,
  attendees: 3,
  costCents: 1950,
};

describe('DiningClassStudents', () => {
  let refresh: MockInstance<typeof sessionService.refresh>;
  let getClassList: MockInstance<typeof diningReportsService.getClassList>;

  beforeEach(() => {
    refresh = vi.spyOn(sessionService, 'refresh');
    refresh.mockResolvedValue({ status: 'authenticated', data: sessionOf('ADMIN') });
    getClassList = vi.spyOn(diningReportsService, 'getClassList');
    getClassList.mockResolvedValue({ status: 'loaded', classList: classListOf() });
    vi.mocked(downloadFile).mockReset();
  });

  afterEach(async () => {
    refresh.mockRestore();
    getClassList.mockRestore();
    await i18n.changeLanguage('es');
  });

  function renderRow(overrides: Partial<typeof row> = {}) {
    return render(
      <MemoryRouter>
        <SessionProvider>
          <ul>
            <DiningClassStudents
              calendarId={ACTIVE_ID}
              calendarName="2026-2027"
              day="2026-11-09"
              row={{ ...row, ...overrides }}
              euros={(cents) => `${String(cents / 100)} €`}
            />
          </ul>
        </SessionProvider>
      </MemoryRouter>,
    );
  }

  const toggle = async () => screen.findByRole('button', { name: `Ver alumnos de ${NAME}` });

  it('is folded at first, without asking for anything, with an accessible button of at least 44 px', async () => {
    renderRow();

    const button = await toggle();
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button).toHaveAttribute('aria-controls');
    expect(button).toHaveStyle({ minHeight: '2.75rem' });
    expect(getClassList).not.toHaveBeenCalled();
    expect(screen.getByText(`${row.courseName} · ${row.className}`)).toBeInTheDocument();
  });

  it('asks for the students when it is expanded and shows them with their data and marks', async () => {
    renderRow();
    const user = userEvent.setup();

    await user.click(await toggle());

    expect(getClassList).toHaveBeenCalledWith(
      expect.any(Function),
      ACTIVE_ID,
      CLASS_A_ID,
      '2026-11-09',
    );
    expect(await screen.findByText('Abad, Luis')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `Ver alumnos de ${NAME}` })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    const list = screen.getByRole('list', { name: `Alumnos de ${NAME}` });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(within(items[0] as HTMLElement).getByText(texts.classList.added)).toBeInTheDocument();
    expect(within(items[1] as HTMLElement).getByText('García López, Ana')).toBeInTheDocument();
    expect(within(items[1] as HTMLElement).getByText('Sin gluten')).toBeInTheDocument();
    expect(within(items[1] as HTMLElement).getByText('Alergia a las nueces')).toBeInTheDocument();
    expect(within(items[2] as HTMLElement).getByText(texts.classList.deleted)).toBeInTheDocument();
    expect(screen.getByText('3 asistentes')).toBeInTheDocument();
  });

  it('shows the meal type as a chip with the background of its color, and nothing without a type', async () => {
    renderRow();

    await userEvent.setup().click(await toggle());

    const items = within(
      await screen.findByRole('list', { name: `Alumnos de ${NAME}` }),
    ).getAllByRole('listitem');
    const chip = within(items[1] as HTMLElement).getByText('Sin gluten');
    expect(chip).toHaveClass('cs-meal-type-chip');
    expect(chip).toHaveStyle({
      backgroundColor: SUBJECT_COLOR_STYLES.orange.background,
      color: SUBJECT_COLOR_STYLES.orange.text,
    });
    expect((items[0] as HTMLElement).querySelector('.cs-meal-type-chip')).toBeNull();
    expect((items[2] as HTMLElement).querySelector('.cs-meal-type-chip')).toBeNull();
  });

  it('puts the chip in the same line as the name, after it, and the observations and «Añadido» below', async () => {
    renderRow();

    await userEvent.setup().click(await toggle());

    const items = within(
      await screen.findByRole('list', { name: `Alumnos de ${NAME}` }),
    ).getAllByRole('listitem');
    const ana = items[1] as HTMLElement;
    const name = within(ana).getByText('García López, Ana');
    const chip = within(ana).getByText('Sin gluten');
    // El nombre y el chip comparten un contenedor de una línea (que se parte solo si no caben).
    expect(name.parentElement).toBe(chip.parentElement);
    expect(name.parentElement).toHaveClass('d-flex', 'flex-wrap', 'align-items-center', 'gap-2');
    expect(name.nextElementSibling).toBe(chip);
    // Las observaciones van en su propia línea, fuera de ese contenedor.
    const observations = within(ana).getByText('Alergia a las nueces');
    expect(name.parentElement?.contains(observations)).toBe(false);
    expect(ana.children[0]).toBe(name.parentElement);
    expect(ana.children[1]).toBe(observations);
    const added = within(items[0] as HTMLElement).getByText(texts.classList.added);
    expect((items[0] as HTMLElement).children[0]?.contains(added)).toBe(false);
  });

  it('shows only the name, with no chip or empty gap, for a student without a type or a deleted one', async () => {
    renderRow();

    await userEvent.setup().click(await toggle());

    const items = within(
      await screen.findByRole('list', { name: `Alumnos de ${NAME}` }),
    ).getAllByRole('listitem');
    for (const index of [0, 2]) {
      const line = (items[index] as HTMLElement).children[0] as HTMLElement;
      expect(line.querySelector('.cs-meal-type-chip')).toBeNull();
      expect(line.children).toHaveLength(1);
    }
  });

  it('never shows the scholarship mark, only «Añadido» and «Alumno borrado»', async () => {
    renderRow();

    await userEvent.setup().click(await toggle());

    await screen.findByText('Abad, Luis');
    expect(screen.queryByText('Beca')).not.toBeInTheDocument();
    expect(screen.getAllByText(texts.classList.added)).toHaveLength(1);
    expect(screen.getAllByText(texts.classList.deleted)).toHaveLength(1);
  });

  it('shows «Cargando…» as a status while the students are being asked for', async () => {
    getClassList.mockReturnValue(new Promise(() => undefined));
    renderRow();

    await userEvent.setup().click(await toggle());

    expect(await screen.findByRole('status')).toHaveTextContent(texts.classList.loading);
  });

  it('shows a notice with «Reintentar» when the request fails, and asks again', async () => {
    getClassList.mockResolvedValueOnce({ status: 'unavailable' });
    renderRow();
    const user = userEvent.setup();

    await user.click(await toggle());

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(texts.classList.loadError);
    await user.click(within(alert).getByRole('button', { name: texts.retry }));
    expect(await screen.findByText('Abad, Luis')).toBeInTheDocument();
    expect(getClassList).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('does not ask again for a class already loaded when it is folded and expanded again', async () => {
    renderRow();
    const user = userEvent.setup();

    await user.click(await toggle());
    await screen.findByText('Abad, Luis');
    await user.click(await toggle());
    expect(await toggle()).toHaveAttribute('aria-expanded', 'false');
    await user.click(await toggle());

    expect(await screen.findByText('Abad, Luis')).toBeInTheDocument();
    expect(getClassList).toHaveBeenCalledTimes(1);
  });

  it('says that no student has eaten, without a list or an export, when the list has no attendees', async () => {
    getClassList.mockResolvedValue({
      status: 'loaded',
      classList: classListOf({ attendees: 0, students: [] }),
    });
    renderRow({ attendees: 0 });

    await userEvent.setup().click(await toggle());

    expect(await screen.findByText(texts.classList.empty)).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: `Alumnos de ${NAME}` })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /exportar/iu })).not.toBeInTheDocument();
  });

  it('has no button to expand a class without a list', async () => {
    renderRow({ listed: false, attendees: 0, costCents: 0 });

    expect(await screen.findByText(texts.day.notListed)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('exports only that class when «Exportar» is pressed, and not before it is expanded', async () => {
    renderRow();
    const user = userEvent.setup();
    expect(screen.queryByRole('button', { name: /exportar/iu })).not.toBeInTheDocument();

    await user.click(await toggle());
    await user.click(await screen.findByRole('button', { name: `Exportar la lista de ${NAME}` }));

    expect(downloadFile).toHaveBeenCalledTimes(1);
    const file = vi.mocked(downloadFile).mock.calls[0]?.[0];
    expect(file?.fileName).toBe('lista-comedor-1o-primaria-a-2026-11-09.html');
    expect(file?.content).toContain('Calendario: 2026-2027');
    expect(file?.content).toContain('García López, Ana');
  });

  it('has no accessibility violations with the 12 colors of meal type', async () => {
    getClassList.mockResolvedValue({
      status: 'loaded',
      classList: classListOf({
        attendees: SUBJECT_COLORS.length,
        students: SUBJECT_COLORS.map((color, index) => ({
          studentId: `s${String(index)}`,
          deleted: false,
          lastName: `Apellido ${String(index)}`,
          firstName: 'Ana',
          mealType: { id: `${MEAL_TYPE_ID}-${String(index)}`, name: `Tipo ${color}`, color },
          observations: null,
          added: false,
        })),
      }),
    });
    const { container } = renderRow();

    await userEvent.setup().click(await toggle());
    await screen.findByText('Tipo gray');

    await waitFor(async () => {
      expect(await wcagViolations(container)).toEqual([]);
    });
  });

  it('has no accessibility violations expanded', async () => {
    const { container } = renderRow();

    await userEvent.setup().click(await toggle());
    await screen.findByText('Abad, Luis');

    await waitFor(async () => {
      expect(await wcagViolations(container)).toEqual([]);
    });
  });
});
