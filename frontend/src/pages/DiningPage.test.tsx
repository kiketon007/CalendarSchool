import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { MemoryRouter, Route, Routes, type InitialEntry } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import es from '../i18n/es.json';
import i18n from '../i18n/i18n';
import { coursesService } from '../services/coursesService';
import { diningAttendanceService } from '../services/diningAttendanceService';
import { diningCalendarsService } from '../services/diningCalendarsService';
import { sessionService } from '../services/sessionService';
import { SessionProvider } from '../session/SessionProvider';
import {
  ACTIVE_ID,
  ARCHIVED_ID,
  activeCalendar,
  archivedCalendar,
  courses,
  sessionOf,
  summaryOf,
} from '../testSupport/dining';
import { wcagViolations } from '../testSupport/wcag';
import { DiningPage } from './DiningPage';

const texts = es.dining;

describe('DiningPage', () => {
  let refresh: MockInstance<typeof sessionService.refresh>;
  let list: MockInstance<typeof diningCalendarsService.list>;
  let get: MockInstance<typeof diningCalendarsService.get>;
  let today: MockInstance<typeof diningAttendanceService.today>;
  let courseList: MockInstance<typeof coursesService.list>;

  function signInAs(role: 'ADMIN' | 'MEMBER') {
    refresh.mockResolvedValue({ status: 'authenticated', data: sessionOf(role) });
  }

  beforeEach(() => {
    refresh = vi.spyOn(sessionService, 'refresh');
    signInAs('ADMIN');
    list = vi.spyOn(diningCalendarsService, 'list');
    get = vi.spyOn(diningCalendarsService, 'get');
    get.mockResolvedValue({ status: 'loaded', calendar: activeCalendar });
    // La sección «Pasar lista» pide el estado de hoy y los cursos, nunca el calendario.
    today = vi.spyOn(diningAttendanceService, 'today');
    today.mockResolvedValue({
      status: 'loaded',
      today: { date: '2026-11-10', status: 'OPEN', attendees: 0 },
    });
    courseList = vi.spyOn(coursesService, 'list');
    courseList.mockResolvedValue({ status: 'loaded', courses });
  });

  afterEach(async () => {
    vi.useRealTimers();
    refresh.mockRestore();
    list.mockRestore();
    get.mockRestore();
    today.mockRestore();
    courseList.mockRestore();
    await i18n.changeLanguage('es');
  });

  function renderPage(entry: InitialEntry = '/comedor', strict = false) {
    const tree = (
      <MemoryRouter initialEntries={[entry]}>
        <SessionProvider>
          <Routes>
            <Route path="/comedor" element={<DiningPage />} />
          </Routes>
        </SessionProvider>
      </MemoryRouter>
    );
    return render(strict ? <StrictMode>{tree}</StrictMode> : tree);
  }

  it('offers to create the calendar to an administrator without calendars', async () => {
    list.mockResolvedValue({ status: 'loaded', calendars: [] });
    renderPage();

    expect(await screen.findByText(texts.list.empty)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: texts.list.create })).toHaveAttribute(
      'href',
      '/comedor/calendarios/nuevo',
    );
    expect(screen.getByText(texts.list.noArchived)).toBeInTheDocument();
    expect(get).not.toHaveBeenCalled();
  });

  it('shows the active calendar with its period and the price of today, and the archived ones below', async () => {
    list.mockResolvedValue({
      status: 'loaded',
      calendars: [summaryOf(activeCalendar), summaryOf(archivedCalendar)],
    });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-02-01T12:00:00Z'));
    renderPage();

    expect(await screen.findByRole('heading', { name: /2026-2027/u })).toBeInTheDocument();
    expect(await screen.findByText(/Precio actual: 7,00/u)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver el calendario 2026-2027' })).toHaveAttribute(
      'href',
      `/comedor/calendarios/${ACTIVE_ID}`,
    );
    expect(screen.getByRole('link', { name: 'Ver el calendario 2025-2026' })).toHaveAttribute(
      'href',
      `/comedor/calendarios/${ARCHIVED_ID}`,
    );
    expect(screen.queryByText(texts.list.empty)).not.toBeInTheDocument();
  });

  it('links the active calendar to its report with the calendar name in the accessible name', async () => {
    list.mockResolvedValue({
      status: 'loaded',
      calendars: [summaryOf(activeCalendar), summaryOf(archivedCalendar)],
    });
    renderPage();

    const link = await screen.findByRole('link', { name: 'Recuentos y coste de 2026-2027' });

    expect(link).toHaveAttribute('href', `/comedor/calendarios/${ACTIVE_ID}/informe`);
    expect(link).toHaveTextContent(texts.report.link);
    expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it('does not link the archived calendars to their report', async () => {
    list.mockResolvedValue({
      status: 'loaded',
      calendars: [summaryOf(activeCalendar), summaryOf(archivedCalendar)],
    });
    renderPage();

    await screen.findByRole('link', { name: 'Recuentos y coste de 2026-2027' });

    expect(screen.getAllByRole('link', { name: /Recuentos y coste/u })).toHaveLength(1);
    expect(
      screen.queryByRole('link', { name: 'Recuentos y coste de 2025-2026' }),
    ).not.toBeInTheDocument();
  });

  it('does not offer the report without an active calendar', async () => {
    list.mockResolvedValue({ status: 'loaded', calendars: [summaryOf(archivedCalendar)] });
    renderPage();

    expect(await screen.findByText(texts.list.empty)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Recuentos y coste/u })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: texts.list.create })).toBeInTheDocument();
  });

  it('does not offer the report to a member', async () => {
    signInAs('MEMBER');
    renderPage();

    expect(await screen.findByText(texts.memberOnly)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Recuentos y coste/u })).not.toBeInTheDocument();
  });

  it('keeps the report link in English with the calendar name', async () => {
    await i18n.changeLanguage('en');
    list.mockResolvedValue({ status: 'loaded', calendars: [summaryOf(activeCalendar)] });
    renderPage();

    expect(
      await screen.findByRole('link', { name: 'Counts and cost of 2026-2027' }),
    ).toBeInTheDocument();
  });

  it('still shows the active calendar when its price cannot be read', async () => {
    list.mockResolvedValue({ status: 'loaded', calendars: [summaryOf(activeCalendar)] });
    get.mockResolvedValue({ status: 'unavailable' });
    renderPage();

    expect(await screen.findByRole('heading', { name: /2026-2027/u })).toBeInTheDocument();
    expect(screen.queryByText(/Precio actual/u)).not.toBeInTheDocument();
  });

  it('asks for the list once even when StrictMode runs the effect twice', async () => {
    list.mockResolvedValue({ status: 'loaded', calendars: [] });
    renderPage('/comedor', true);

    await screen.findByText(texts.list.empty);

    expect(list).toHaveBeenCalledTimes(1);
  });

  it('offers to retry when the list fails', async () => {
    const user = userEvent.setup();
    list.mockResolvedValueOnce({ status: 'unavailable' });
    list.mockResolvedValueOnce({ status: 'loaded', calendars: [] });
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent(texts.loadError);
    await user.click(screen.getByRole('button', { name: texts.retry }));

    expect(await screen.findByText(texts.list.empty)).toBeInTheDocument();
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('tells a member that only administrators set it up, without asking the server', async () => {
    signInAs('MEMBER');
    renderPage();

    expect(await screen.findByText(texts.memberOnly)).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: texts.attendance.section.title }),
    ).toBeInTheDocument();
    expect(list).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
  });

  it('shows the notice that the previous page left, as plain text', async () => {
    list.mockResolvedValue({ status: 'loaded', calendars: [summaryOf(activeCalendar)] });
    renderPage({ pathname: '/comedor', state: { diningArchived: '<b>2025-2026</b>' } });

    expect(await screen.findByText('Calendario «<b>2025-2026</b>» archivado')).toBeInTheDocument();
  });

  it('ignores a notice with another shape', async () => {
    list.mockResolvedValue({ status: 'loaded', calendars: [] });
    renderPage({ pathname: '/comedor', state: { diningCreated: 42 } });

    await screen.findByText(texts.list.empty);
    expect(screen.queryByText(/creado/u)).not.toBeInTheDocument();
  });

  it('has no accessibility violations', async () => {
    list.mockResolvedValue({
      status: 'loaded',
      calendars: [summaryOf(activeCalendar), summaryOf(archivedCalendar)],
    });
    const { container } = renderPage();
    await screen.findByRole('heading', { name: /2026-2027/u });
    await waitFor(() => {
      expect(screen.getByText(/Precio actual/u)).toBeInTheDocument();
    });

    expect(await wcagViolations(container)).toEqual([]);
  });
});
