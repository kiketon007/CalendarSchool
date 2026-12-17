import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import es from '../i18n/es.json';
import i18n from '../i18n/i18n';
import { coursesService } from '../services/coursesService';
import { diningAttendanceService } from '../services/diningAttendanceService';
import { sessionService } from '../services/sessionService';
import { SessionProvider } from '../session/SessionProvider';
import { CLASS_A_ID, CLASS_B_ID, courses, sessionOf } from '../testSupport/dining';
import { wcagViolations } from '../testSupport/wcag';
import { DiningAttendanceSection } from './DiningAttendanceSection';

const texts = es.dining.attendance;

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

describe('DiningAttendanceSection', () => {
  let refresh: MockInstance<typeof sessionService.refresh>;
  let today: MockInstance<typeof diningAttendanceService.today>;
  let list: MockInstance<typeof coursesService.list>;

  function signInAs(role: 'ADMIN' | 'MEMBER', defaultClassId: string | null = null) {
    refresh.mockResolvedValue({
      status: 'authenticated',
      data: sessionOf(role, defaultClassId),
    });
  }

  beforeEach(() => {
    refresh = vi.spyOn(sessionService, 'refresh');
    signInAs('MEMBER');
    today = vi.spyOn(diningAttendanceService, 'today');
    today.mockResolvedValue({
      status: 'loaded',
      today: { date: '2026-11-10', status: 'OPEN', attendees: 0 },
    });
    list = vi.spyOn(coursesService, 'list');
    list.mockResolvedValue({ status: 'loaded', courses });
  });

  afterEach(async () => {
    refresh.mockRestore();
    today.mockRestore();
    list.mockRestore();
    await i18n.changeLanguage('es');
  });

  function renderSection(strict = false) {
    const tree = (
      <MemoryRouter initialEntries={['/comedor']}>
        <SessionProvider>
          <Routes>
            <Route path="/comedor" element={<DiningAttendanceSection />} />
            <Route path="/comedor/asistencia/:classId" element={<Where />} />
            <Route path="/cursos" element={<Where />} />
          </Routes>
        </SessionProvider>
      </MemoryRouter>
    );
    return render(strict ? <StrictMode>{tree}</StrictMode> : tree);
  }

  it('says that today there is canteen and offers the classes grouped by course', async () => {
    renderSection();

    expect(await screen.findByText(/^Hoy, 10 nov.* 2026, hay comedor\.$/u)).toBeInTheDocument();
    const select = screen.getByRole('combobox', { name: texts.section.classLabel });
    const group = screen.getByRole('group', { name: '1º Primaria' });
    expect(group).toContainElement(screen.getByRole('option', { name: 'A' }));
    expect(select).toHaveValue('');
    // «2º Primaria» no tiene clases: no ofrece un grupo vacío.
    expect(screen.queryByRole('group', { name: '2º Primaria' })).not.toBeInTheDocument();
  });

  it('tells how many students have eaten today, only on a day with canteen', async () => {
    today.mockResolvedValue({
      status: 'loaded',
      today: { date: '2026-11-10', status: 'OPEN', attendees: 18 },
    });
    const { unmount } = renderSection();
    expect(await screen.findByTestId('dining-today-attendees')).toHaveTextContent(
      'Hoy han comido 18 alumnos',
    );
    unmount();

    today.mockResolvedValue({
      status: 'loaded',
      today: { date: '2026-11-10', status: 'OPEN', attendees: 1 },
    });
    const second = renderSection();
    expect(await screen.findByTestId('dining-today-attendees')).toHaveTextContent(
      'Hoy ha comido 1 alumno',
    );
    second.unmount();

    today.mockResolvedValue({
      status: 'loaded',
      today: { date: '2026-11-07', status: 'WEEKEND', attendees: 0 },
    });
    renderSection();
    await screen.findByTestId('dining-today-status');
    expect(screen.queryByTestId('dining-today-attendees')).not.toBeInTheDocument();
  });

  it('takes the chosen class to its panel', async () => {
    const user = userEvent.setup();
    renderSection();
    const submit = await screen.findByRole('button', { name: texts.section.submit });
    expect(submit).toBeDisabled();

    await user.selectOptions(
      screen.getByRole('combobox', { name: texts.section.classLabel }),
      CLASS_B_ID,
    );
    await user.click(submit);

    expect(await screen.findByTestId('where')).toHaveTextContent(
      `/comedor/asistencia/${CLASS_B_ID}`,
    );
  });

  it.each([
    ['WEEKEND', 'es fin de semana'],
    ['CLOSED', 'es un día sin comedor'],
    ['OUTSIDE_PERIOD', 'queda fuera del periodo del calendario'],
    ['NO_ACTIVE_CALENDAR', 'no hay un calendario del comedor vigente'],
  ] as const)('says why there is no canteen today (%s)', async (status, reason) => {
    today.mockResolvedValue({
      status: 'loaded',
      today: { date: '2026-11-07', status, attendees: 0 },
    });
    renderSection();

    expect(await screen.findByTestId('dining-today-status')).toHaveTextContent(
      `Hoy no hay comedor: ${reason}.`,
    );
  });

  it('does not let a member open the panel when there is no canteen, but lets an administrator', async () => {
    const user = userEvent.setup();
    today.mockResolvedValue({
      status: 'loaded',
      today: { date: '2026-11-07', status: 'WEEKEND', attendees: 0 },
    });
    const { unmount } = renderSection();
    await screen.findByTestId('dining-today-status');
    await user.selectOptions(
      screen.getByRole('combobox', { name: texts.section.classLabel }),
      CLASS_A_ID,
    );
    expect(screen.getByRole('button', { name: texts.section.submit })).toBeDisabled();
    unmount();

    signInAs('ADMIN');
    renderSection();
    await screen.findByTestId('dining-today-status');
    await user.selectOptions(
      screen.getByRole('combobox', { name: texts.section.classLabel }),
      CLASS_A_ID,
    );
    expect(screen.getByRole('button', { name: texts.section.submit })).toBeEnabled();
  });

  describe('default class of the user', () => {
    const classSelect = () => screen.getByRole('combobox', { name: texts.section.classLabel });

    it('shows the default class already chosen, without opening the panel by itself', async () => {
      const user = userEvent.setup();
      signInAs('MEMBER', CLASS_B_ID);
      renderSection();

      await screen.findByTestId('dining-today-status');
      expect(classSelect()).toHaveValue(CLASS_B_ID);
      expect(screen.queryByTestId('where')).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: texts.section.submit }));
      expect(await screen.findByTestId('where')).toHaveTextContent(
        `/comedor/asistencia/${CLASS_B_ID}`,
      );
    });

    it('also shows it to an administrator', async () => {
      signInAs('ADMIN', CLASS_A_ID);
      renderSection();

      await screen.findByTestId('dining-today-status');
      expect(classSelect()).toHaveValue(CLASS_A_ID);
    });

    it.each([
      ['has none', null],
      ['has one that is not among the loaded classes, because it was deleted', 'class-gone'],
    ])('asks to choose a class when the user %s', async (_name, defaultClassId) => {
      signInAs('MEMBER', defaultClassId);
      renderSection();

      await screen.findByTestId('dining-today-status');
      expect(classSelect()).toHaveValue('');
      expect(screen.getByRole('option', { name: texts.section.classPlaceholder })).toBeVisible();
      expect(screen.getByRole('button', { name: texts.section.submit })).toBeDisabled();
    });

    it('lets the user choose another class by hand, and shows the default again on the next visit', async () => {
      const user = userEvent.setup();
      signInAs('MEMBER', CLASS_A_ID);
      const first = renderSection();
      await screen.findByTestId('dining-today-status');

      await user.selectOptions(classSelect(), CLASS_B_ID);
      expect(classSelect()).toHaveValue(CLASS_B_ID);
      first.unmount();

      renderSection();
      await screen.findByTestId('dining-today-status');
      expect(classSelect()).toHaveValue(CLASS_A_ID);
    });

    it('shows it on a day without canteen, with the button disabled for a member', async () => {
      today.mockResolvedValue({
        status: 'loaded',
        today: { date: '2026-11-07', status: 'WEEKEND', attendees: 0 },
      });
      signInAs('MEMBER', CLASS_A_ID);
      renderSection();

      await screen.findByTestId('dining-today-status');
      expect(classSelect()).toHaveValue(CLASS_A_ID);
      expect(screen.getByRole('button', { name: texts.section.submit })).toBeDisabled();
    });
  });

  it('tells there are no classes and, to an administrator, links to the courses', async () => {
    list.mockResolvedValue({ status: 'loaded', courses: [courses[1] as (typeof courses)[number]] });
    const { unmount } = renderSection();
    expect(await screen.findByText(texts.section.noClasses)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: texts.section.goToCourses })).not.toBeInTheDocument();
    unmount();

    signInAs('ADMIN');
    renderSection();
    expect(await screen.findByRole('link', { name: texts.section.goToCourses })).toHaveAttribute(
      'href',
      '/cursos',
    );
  });

  it('asks for the day and the courses once even when StrictMode runs the effect twice', async () => {
    renderSection(true);

    await screen.findByTestId('dining-today-status');

    expect(today).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledTimes(1);
  });

  it('offers to retry when something fails', async () => {
    const user = userEvent.setup();
    today.mockResolvedValueOnce({ status: 'unavailable' });
    renderSection();

    expect(await screen.findByRole('alert')).toHaveTextContent(texts.section.loadError);
    await user.click(screen.getByRole('button', { name: es.dining.retry }));

    expect(await screen.findByTestId('dining-today-status')).toBeInTheDocument();
    expect(today).toHaveBeenCalledTimes(2);
  });

  it('shows the texts in English', async () => {
    await i18n.changeLanguage('en');
    renderSection();

    expect(
      await screen.findByText(/^Today, Nov.* 10, 2026, the canteen is open\.$/u),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Take attendance' })).toBeInTheDocument();
  });

  it('has no accessibility violations', async () => {
    const { container } = renderSection();
    await screen.findByTestId('dining-today-status');
    await waitFor(() => {
      expect(screen.getByRole('combobox')).toBeInTheDocument();
    });

    expect(await wcagViolations(container)).toEqual([]);
  });
});
