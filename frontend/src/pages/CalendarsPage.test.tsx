import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { StrictMode } from 'react';
import { MemoryRouter, Route, Routes, type InitialEntry } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import es from '../i18n/es.json';
import i18n from '../i18n/i18n';
import {
  calendarsService,
  type Calendar,
  type CalendarsOutcome,
} from '../services/calendarsService';
import { sessionService, type SessionData } from '../services/sessionService';
import { SessionProvider } from '../session/SessionProvider';
import { CalendarsPage } from './CalendarsPage';

const texts = es.calendars;

function sessionOf(role: 'ADMIN' | 'MEMBER'): SessionData {
  return {
    session: { accessToken: 'signed.access.token', expiresIn: 900 },
    user: {
      id: '0192f5a0-0000-7000-8000-0000000000a1',
      email: 'jose.garcia@example.com',
      firstName: 'José María',
      lastName: 'García-López',
      role,
      defaultClassId: null,
    },
    school: { id: '0192f5a0-0000-7000-8000-000000000001', name: 'CEIP Lluís Vives' },
  };
}

const CREATED_AT = '2026-10-23T09:30:00.000Z';

const primary: Calendar = {
  id: 'cal-1',
  name: 'Primaria',
  createdAt: CREATED_AT,
  periods: [
    { type: 'SESSION', startTime: '09:00', endTime: '09:45' },
    { type: 'SESSION', startTime: '09:45', endTime: '10:30' },
    { type: 'SESSION', startTime: '10:30', endTime: '11:15' },
    { type: 'BREAK', startTime: '11:15', endTime: '11:45' },
    { type: 'SESSION', startTime: '11:45', endTime: '12:30' },
    { type: 'SESSION', startTime: '12:30', endTime: '13:15' },
    { type: 'SESSION', startTime: '13:15', endTime: '14:00' },
  ],
  courses: [
    { id: 'c1', name: '1º Primaria' },
    { id: 'c2', name: '2º Primaria' },
  ],
};

const infant: Calendar = {
  id: 'cal-2',
  name: 'Infantil',
  createdAt: CREATED_AT,
  periods: [
    { type: 'SESSION', startTime: '09:00', endTime: '09:45' },
    { type: 'BREAK', startTime: '09:45', endTime: '10:30' },
    { type: 'SESSION', startTime: '10:30', endTime: '11:00' },
  ],
  courses: [],
};

async function wcagViolations(container: HTMLElement): Promise<string[]> {
  const results = await axe.run(container, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return results.violations.map((violation) => `${violation.id}: ${violation.help}`);
}

describe('CalendarsPage', () => {
  let refresh: MockInstance<typeof sessionService.refresh>;
  let list: MockInstance<typeof calendarsService.list>;

  function signInAs(role: 'ADMIN' | 'MEMBER') {
    refresh.mockResolvedValue({ status: 'authenticated', data: sessionOf(role) });
  }

  beforeEach(() => {
    refresh = vi.spyOn(sessionService, 'refresh');
    signInAs('MEMBER');
    list = vi.spyOn(calendarsService, 'list');
  });

  afterEach(async () => {
    refresh.mockRestore();
    list.mockRestore();
    await i18n.changeLanguage('es');
  });

  function renderPage(entry: InitialEntry = '/calendarios', strict = false) {
    const tree = (
      <MemoryRouter initialEntries={[entry]}>
        <SessionProvider>
          <Routes>
            <Route path="/calendarios" element={<CalendarsPage />} />
            <Route path="/calendarios/nuevo" element={<div data-testid="create-calendar-page" />} />
          </Routes>
        </SessionProvider>
      </MemoryRouter>
    );
    return render(strict ? <StrictMode>{tree}</StrictMode> : tree);
  }

  function resolvedList(outcome: CalendarsOutcome) {
    list.mockResolvedValue(outcome);
  }

  const card = (name: string) => screen.getByRole('article', { name });

  it('shows a status while loading', async () => {
    list.mockReturnValue(new Promise(() => undefined));
    renderPage();

    expect(await screen.findByRole('status')).toHaveTextContent(texts.loading);
  });

  it('asks for the list once, also in strict mode', async () => {
    resolvedList({ status: 'loaded', calendars: [primary] });
    renderPage('/calendarios', true);

    await screen.findByRole('heading', { level: 3, name: 'Primaria' });

    expect(list).toHaveBeenCalledOnce();
  });

  describe('a calendar', () => {
    beforeEach(() => {
      resolvedList({ status: 'loaded', calendars: [primary, infant] });
    });

    it('is a card per calendar with its name as a heading, in the order of the service', async () => {
      renderPage();

      const headings = await screen.findAllByRole('heading', { level: 3 });

      expect(headings.map((heading) => heading.textContent)).toEqual(['Primaria', 'Infantil']);
    });

    it('lists the periods in order, with the session numbers and the break', async () => {
      renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Primaria' });

      const periods = within(
        screen.getByRole('list', { name: 'Periodos del calendario Primaria' }),
      );

      expect(periods.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
        'Sesión 1 · 09:00–09:45',
        'Sesión 2 · 09:45–10:30',
        'Sesión 3 · 10:30–11:15',
        'Recreo · 11:15–11:45',
        'Sesión 4 · 11:45–12:30',
        'Sesión 5 · 12:30–13:15',
        'Sesión 6 · 13:15–14:00',
      ]);
    });

    it('shows the summary of the day, without counting the breaks', async () => {
      renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Primaria' });

      expect(
        within(card('Primaria')).getByText(
          '6 sesiones al día · 30 a la semana · 270 minutos lectivos al día',
        ),
      ).toBeVisible();
      expect(
        within(card('Infantil')).getByText(
          '2 sesiones al día · 10 a la semana · 75 minutos lectivos al día',
        ),
      ).toBeVisible();
    });

    it('shows the courses that follow it, or that it has none', async () => {
      renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Primaria' });

      expect(within(card('Primaria')).getByText('1º Primaria, 2º Primaria')).toBeVisible();
      expect(within(card('Infantil')).getByText(texts.noCourses)).toBeVisible();
    });

    it('writes the names as plain text', async () => {
      resolvedList({
        status: 'loaded',
        calendars: [
          { ...primary, name: '<b>Primaria</b>', courses: [{ id: 'x', name: '<i>1º</i>' }] },
        ],
      });
      renderPage();

      expect(
        await screen.findByRole('heading', { level: 3, name: '<b>Primaria</b>' }),
      ).toBeVisible();
      expect(screen.getByText('<i>1º</i>')).toBeVisible();
    });
  });

  describe('according to the role', () => {
    it('offers "Create calendar" to an administrator, which goes to the form', async () => {
      signInAs('ADMIN');
      resolvedList({ status: 'loaded', calendars: [primary] });
      renderPage();

      const link = await screen.findByRole('link', { name: texts.create });

      expect(link).toHaveAttribute('href', '/calendarios/nuevo');
      expect(screen.queryByText(texts.readOnly)).not.toBeInTheDocument();
    });

    it('does not paint "Create calendar" for a member, who is told why', async () => {
      resolvedList({ status: 'loaded', calendars: [primary] });
      renderPage();

      expect(await screen.findByText(texts.readOnly)).toBeVisible();
      expect(screen.queryByRole('link', { name: texts.create })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: texts.create })).not.toBeInTheDocument();
    });

    it('offers "Edit" on every card to an administrator, with the name of the calendar, going to its edit page', async () => {
      signInAs('ADMIN');
      resolvedList({ status: 'loaded', calendars: [primary, infant] });
      renderPage();

      const link = await screen.findByRole('link', { name: 'Editar Primaria' });

      expect(link).toHaveAttribute('href', '/calendarios/cal-1/editar');
      expect(within(card('Primaria')).getByRole('link', { name: 'Editar Primaria' })).toBe(link);
      expect(screen.getByRole('link', { name: 'Editar Infantil' })).toHaveAttribute(
        'href',
        '/calendarios/cal-2/editar',
      );
      expect(link).toHaveTextContent(texts.edit);
    });

    it('does not paint "Edit" for a member', async () => {
      resolvedList({ status: 'loaded', calendars: [primary, infant] });
      renderPage();

      await screen.findByText(texts.readOnly);

      expect(screen.queryByRole('link', { name: /^Editar/ })).not.toBeInTheDocument();
    });

    it('shows the same calendars to both roles', async () => {
      resolvedList({ status: 'loaded', calendars: [primary, infant] });
      renderPage();

      expect(await screen.findAllByRole('article')).toHaveLength(2);
    });
  });

  describe('without calendars', () => {
    it('says so, with "Create calendar", to an administrator', async () => {
      signInAs('ADMIN');
      resolvedList({ status: 'loaded', calendars: [] });
      renderPage();

      expect(await screen.findByText(texts.empty)).toBeVisible();
      expect(screen.getByText(texts.emptyHint)).toBeVisible();
      expect(screen.getByRole('link', { name: texts.create })).toBeVisible();
    });

    it('says so, without the button but with the reason, to a member', async () => {
      resolvedList({ status: 'loaded', calendars: [] });
      renderPage();

      expect(await screen.findByText(texts.empty)).toBeVisible();
      expect(screen.getByText(texts.readOnly)).toBeVisible();
      expect(screen.queryByRole('link', { name: texts.create })).not.toBeInTheDocument();
    });
  });

  it('shows an error with "Retry" when the list cannot be loaded, and asks again', async () => {
    list.mockResolvedValueOnce({ status: 'unavailable' });
    list.mockResolvedValueOnce({ status: 'loaded', calendars: [primary] });
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent(texts.loadError);
    await userEvent.click(screen.getByRole('button', { name: texts.retry }));

    expect(await screen.findByRole('heading', { level: 3, name: 'Primaria' })).toBeVisible();
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('does nothing more when the session is lost: the layout redirects', async () => {
    resolvedList({ status: 'unauthenticated' });
    renderPage();

    await waitFor(() => {
      expect(list).toHaveBeenCalledOnce();
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });

  describe('the notice that comes with the navigation', () => {
    it('shows it as plain text and as a status', async () => {
      resolvedList({ status: 'loaded', calendars: [primary] });
      renderPage({ pathname: '/calendarios', state: { calendarCreated: '<b>Primaria</b>' } });

      expect(await screen.findByText('Calendario «<b>Primaria</b>» creado')).toBeVisible();
      expect(screen.getByRole('status')).toHaveTextContent('Calendario «<b>Primaria</b>» creado');
    });

    it('shows the notice of an edit as plain text and as a status', async () => {
      resolvedList({ status: 'loaded', calendars: [primary] });
      renderPage({ pathname: '/calendarios', state: { calendarUpdated: '<b>Primaria</b>' } });

      expect(await screen.findByText('Calendario «<b>Primaria</b>» actualizado')).toBeVisible();
      expect(screen.getByRole('status')).toHaveTextContent(
        'Calendario «<b>Primaria</b>» actualizado',
      );
    });

    it.each([
      ['an edit name that is not text', { calendarUpdated: 5 }],
      ['an empty edit name', { calendarUpdated: '' }],
    ])('ignores %s', async (_label, state) => {
      resolvedList({ status: 'loaded', calendars: [primary] });
      renderPage({ pathname: '/calendarios', state });

      await screen.findByRole('heading', { level: 3, name: 'Primaria' });

      expect(screen.queryByText(/actualizado/)).not.toBeInTheDocument();
    });

    it.each([
      ['a name that is not text', { calendarCreated: 5 }],
      ['an empty name', { calendarCreated: '' }],
      ['an unrelated state', { courseCreated: 'x' }],
    ])('ignores %s', async (_label, state) => {
      resolvedList({ status: 'loaded', calendars: [primary] });
      renderPage({ pathname: '/calendarios', state });

      await screen.findByRole('heading', { level: 3, name: 'Primaria' });

      expect(screen.queryByText(/creado/)).not.toBeInTheDocument();
    });
  });

  describe('deleting a calendar', () => {
    let remove: MockInstance<typeof calendarsService.delete>;

    beforeEach(() => {
      signInAs('ADMIN');
      resolvedList({ status: 'loaded', calendars: [primary, infant] });
      remove = vi
        .spyOn(calendarsService, 'delete')
        .mockResolvedValue({ status: 'deleted', id: 'cal-1', courseCount: 2 });
    });

    afterEach(() => {
      remove.mockRestore();
    });

    const deleteButton = (name: string) => screen.getByRole('button', { name: `Borrar ${name}` });
    const dialog = () => screen.findByRole('dialog');
    const dialogClosed = () =>
      waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });

    async function confirmDeletion(name: string) {
      await userEvent.click(deleteButton(name));
      const open = await dialog();
      await userEvent.click(within(open).getByRole('button', { name: texts.delete.confirm }));
    }

    it('offers "Delete" on every card to an administrator, with the name of the calendar, and not to a member', async () => {
      renderPage();

      await screen.findByRole('heading', { level: 3, name: 'Primaria' });

      expect(within(card('Primaria')).getByRole('button', { name: 'Borrar Primaria' })).toBe(
        deleteButton('Primaria'),
      );
      expect(deleteButton('Infantil')).toHaveTextContent(texts.deleteButton);
    });

    it('does not paint "Delete" for a member', async () => {
      signInAs('MEMBER');
      renderPage();

      await screen.findByText(texts.readOnly);

      expect(screen.queryByRole('button', { name: /^Borrar/ })).not.toBeInTheDocument();
    });

    it('opens the dialog of the card with its courses and asks for nothing', async () => {
      renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Primaria' });

      await userEvent.click(deleteButton('Primaria'));

      const open = await dialog();
      expect(open).toHaveAccessibleName('¿Borrar el calendario «Primaria»?');
      expect(open).toHaveTextContent(
        'Estos cursos se quedarán sin calendario: 1º Primaria, 2º Primaria',
      );
      expect(remove).not.toHaveBeenCalled();
      expect(list).toHaveBeenCalledOnce();
    });

    it('removes the calendar from the list without asking for it again and says how many courses were left without calendar, as a status', async () => {
      renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Primaria' });

      await confirmDeletion('Primaria');
      await dialogClosed();

      expect(
        await screen.findByText(
          'Calendario «Primaria» eliminado. 2 cursos se quedan sin calendario',
        ),
      ).toBeVisible();
      expect(screen.getByRole('status')).toHaveTextContent('2 cursos se quedan sin calendario');
      expect(screen.queryByRole('article', { name: 'Primaria' })).not.toBeInTheDocument();
      expect(card('Infantil')).toBeVisible();
      expect(remove).toHaveBeenCalledExactlyOnceWith(expect.any(Function), 'cal-1');
      expect(list).toHaveBeenCalledOnce();
    });

    it('uses the count of the server, not the one of the card, in the singular when it is one', async () => {
      remove.mockResolvedValue({ status: 'deleted', id: 'cal-2', courseCount: 1 });
      renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Infantil' });

      await confirmDeletion('Infantil');
      await dialogClosed();

      expect(
        await screen.findByText('Calendario «Infantil» eliminado. 1 curso se queda sin calendario'),
      ).toBeVisible();
    });

    it('does not mention courses when the server left none without calendar', async () => {
      remove.mockResolvedValue({ status: 'deleted', id: 'cal-2', courseCount: 0 });
      renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Infantil' });

      await confirmDeletion('Infantil');
      await dialogClosed();

      expect(await screen.findByText('Calendario «Infantil» eliminado')).toBeVisible();
      expect(screen.queryByText(/se quedan? sin calendario/)).not.toBeInTheDocument();
    });

    it('shows the empty state when the last calendar is deleted', async () => {
      resolvedList({ status: 'loaded', calendars: [infant] });
      remove.mockResolvedValue({ status: 'deleted', id: 'cal-2', courseCount: 0 });
      renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Infantil' });

      await confirmDeletion('Infantil');
      await dialogClosed();

      expect(await screen.findByText(texts.empty)).toBeVisible();
      expect(screen.queryByRole('article')).not.toBeInTheDocument();
    });

    it('moves the focus to the title after deleting, since the button of the card is gone', async () => {
      renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Primaria' });

      await confirmDeletion('Primaria');

      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
      });
    });

    it('replaces the notice that came with the navigation with its own', async () => {
      renderPage({ pathname: '/calendarios', state: { calendarUpdated: 'Infantil' } });
      await screen.findByText('Calendario «Infantil» actualizado');

      await confirmDeletion('Primaria');
      await dialogClosed();

      expect(await screen.findByText(/Calendario «Primaria» eliminado/)).toBeVisible();
      expect(screen.queryByText('Calendario «Infantil» actualizado')).not.toBeInTheDocument();
    });

    it('says that the calendar no longer exists and asks for the list again when it was already gone', async () => {
      remove.mockResolvedValue({ status: 'notFound' });
      renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Primaria' });
      resolvedList({ status: 'loaded', calendars: [infant] });

      await confirmDeletion('Primaria');
      await dialogClosed();

      expect(await screen.findByText(texts.delete.gone)).toBeVisible();
      await waitFor(() => {
        expect(screen.queryByRole('article', { name: 'Primaria' })).not.toBeInTheDocument();
      });
      expect(list).toHaveBeenCalledTimes(2);
    });

    it('keeps the card and shows the error inside the dialog when the deletion fails', async () => {
      remove.mockResolvedValue({ status: 'unavailable' });
      renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Primaria' });

      await confirmDeletion('Primaria');

      const open = await dialog();
      expect(await within(open).findByRole('alert')).toHaveTextContent(texts.delete.error);
      expect(card('Primaria')).toBeVisible();
      expect(screen.queryByText(/eliminado/)).not.toBeInTheDocument();
    });

    it('deletes nothing and gives the focus back to the button when the dialog is cancelled', async () => {
      renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Primaria' });
      await userEvent.click(deleteButton('Primaria'));
      const open = await dialog();

      await userEvent.click(within(open).getByRole('button', { name: texts.delete.cancel }));

      await dialogClosed();
      expect(remove).not.toHaveBeenCalled();
      expect(card('Primaria')).toBeVisible();
      expect(deleteButton('Primaria')).toHaveFocus();
    });

    it('has no accessibility violations with the dialog open and with the notice of the deletion', async () => {
      const view = renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Primaria' });
      await userEvent.click(deleteButton('Primaria'));
      await dialog();
      expect(await wcagViolations(document.body)).toEqual([]);

      await userEvent.click(screen.getByRole('button', { name: texts.delete.confirm }));
      await dialogClosed();
      await screen.findByText(/Calendario «Primaria» eliminado/);
      expect(await wcagViolations(view.container)).toEqual([]);
    });
  });

  it('has no accessibility violations empty, loaded and with an error', async () => {
    signInAs('ADMIN');
    resolvedList({ status: 'loaded', calendars: [] });
    const empty = renderPage();
    await screen.findByText(texts.empty);
    expect(await wcagViolations(empty.container)).toEqual([]);
    empty.unmount();

    resolvedList({ status: 'loaded', calendars: [primary, infant] });
    const loaded = renderPage({ pathname: '/calendarios', state: { calendarUpdated: 'Primaria' } });
    await screen.findByRole('heading', { level: 3, name: 'Primaria' });
    expect(await wcagViolations(loaded.container)).toEqual([]);
    loaded.unmount();

    resolvedList({ status: 'unavailable' });
    const failed = renderPage();
    await screen.findByRole('alert');
    expect(await wcagViolations(failed.container)).toEqual([]);
  });

  it('shows the page in English', async () => {
    await i18n.changeLanguage('en');
    resolvedList({ status: 'loaded', calendars: [] });
    renderPage();

    expect(await screen.findByText('There are no calendars yet')).toBeVisible();
  });

  describe('list page layout (US-UI-LISTS_a)', () => {
    it('renders the page header with the eyebrow, the h1, the description and "Create calendar" for an administrator', async () => {
      signInAs('ADMIN');
      resolvedList({ status: 'loaded', calendars: [primary] });
      renderPage();

      expect(await screen.findByText(texts.eyebrow)).toHaveClass('cs-eyebrow');
      expect(screen.getByRole('heading', { level: 1, name: texts.title })).toBeInTheDocument();
      expect(screen.getByText(texts.description)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: texts.create })).toHaveAttribute(
        'href',
        '/calendarios/nuevo',
      );
    });

    it('does not paint "Create calendar" in the header of a member', async () => {
      resolvedList({ status: 'loaded', calendars: [primary] });
      renderPage();

      await screen.findByText(texts.eyebrow);
      expect(screen.queryByRole('link', { name: texts.create })).toBeNull();
    });

    it('shows the calendars in a region named «Tus calendarios» with the plural counter', async () => {
      resolvedList({ status: 'loaded', calendars: [primary, infant] });
      renderPage();

      const region = await screen.findByRole('region', { name: texts.listTitle });
      expect(within(region).getByRole('heading', { level: 2 })).toHaveTextContent(texts.listTitle);
      expect(within(region).getByText('2 calendarios')).toBeInTheDocument();
    });

    it('uses the singular in the counter with a single calendar', async () => {
      resolvedList({ status: 'loaded', calendars: [primary] });
      renderPage();

      const region = await screen.findByRole('region', { name: texts.listTitle });
      expect(within(region).getByText('1 calendario')).toBeInTheDocument();
    });

    it('keeps the loading, the error and the empty state inside the block, without counter', async () => {
      list.mockResolvedValueOnce({ status: 'unavailable' });
      renderPage();

      const region = screen.getByRole('region', { name: texts.listTitle });
      expect(await within(region).findByText(texts.loadError)).toBeInTheDocument();
      expect(region.querySelector('.cs-list-count')).toBeNull();

      list.mockResolvedValueOnce({ status: 'loaded', calendars: [] });
      await userEvent.click(within(region).getByRole('button', { name: texts.retry }));
      expect(await within(region).findByText(texts.empty)).toBeInTheDocument();
      expect(region.querySelector('.cs-list-count')).toBeNull();
    });

    it('shows the loading status inside the block', () => {
      list.mockReturnValue(new Promise(() => undefined));
      renderPage();

      const region = screen.getByRole('region', { name: texts.listTitle });
      expect(within(region).getByRole('status')).toHaveTextContent(texts.loading);
    });

    it('keeps the read-only text of a member and the notices outside the block', async () => {
      resolvedList({ status: 'loaded', calendars: [primary] });
      renderPage({ pathname: '/calendarios', state: { calendarCreated: 'Primaria' } });

      const region = await screen.findByRole('region', { name: texts.listTitle });
      expect(region).not.toContainElement(screen.getByText(texts.readOnly));
      expect(region).not.toContainElement(screen.getByText('Calendario «Primaria» creado'));
    });

    it('puts the header of the block on its own card and every calendar on another one', async () => {
      resolvedList({ status: 'loaded', calendars: [primary, infant] });
      renderPage();

      const region = await screen.findByRole('region', { name: texts.listTitle });
      expect(region).not.toHaveClass('cs-card');
      expect(
        within(region).getByRole('heading', { level: 2 }).closest('.cs-list-header'),
      ).toHaveClass('cs-card');
      expect(within(region).getAllByRole('article')).toHaveLength(2);
      expect(card('Primaria')).toHaveClass('cs-card', 'cs-calendar-card');
    });

    it('shows in each calendar the school day, the summary and the assigned courses', async () => {
      resolvedList({ status: 'loaded', calendars: [primary, infant] });
      renderPage();

      await screen.findByRole('heading', { level: 3, name: 'Primaria' });
      const primaryCard = within(card('Primaria'));
      expect(primaryCard.getByText(texts.dayLabel)).toHaveClass('cs-section-label');
      expect(primaryCard.getByText(texts.coursesLabel)).toHaveClass('cs-section-label');
      expect(
        primaryCard.getByRole('list', { name: 'Periodos del calendario Primaria' }),
      ).toBeVisible();
      expect(primaryCard.getByText('1º Primaria, 2º Primaria')).toBeVisible();
      expect(primaryCard.queryByText(/^Cursos:/)).toBeNull();
      expect(within(card('Infantil')).getByText(texts.noCourses)).toBeVisible();
    });

    it('does not show any stage or colour of the calendar', async () => {
      resolvedList({ status: 'loaded', calendars: [primary] });
      renderPage();

      await screen.findByRole('heading', { level: 3, name: 'Primaria' });
      const primaryCard = card('Primaria');
      expect(primaryCard.querySelectorAll('.cs-tone-lavender')).toHaveLength(1);
      expect(primaryCard.querySelector('.cs-calendar-mark')).toHaveAttribute('aria-hidden', 'true');
      expect(primaryCard.querySelector('.badge')).toBeNull();
    });

    it('draws the icons of "Edit" and "Delete" as decorative for an administrator', async () => {
      signInAs('ADMIN');
      resolvedList({ status: 'loaded', calendars: [primary] });
      renderPage();

      await screen.findByRole('heading', { level: 3, name: 'Primaria' });
      const edit = within(card('Primaria')).getByRole('link', {
        name: 'Editar Primaria',
      });
      const remove = within(card('Primaria')).getByRole('button', {
        name: 'Borrar Primaria',
      });
      expect(edit.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
      expect(remove.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    });
  });
});
