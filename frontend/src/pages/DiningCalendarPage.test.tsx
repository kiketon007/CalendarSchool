import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { MemoryRouter, Route, Routes, useLocation, type InitialEntry } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import es from '../i18n/es.json';
import i18n from '../i18n/i18n';
import { diningCalendarsService, type DiningCalendar } from '../services/diningCalendarsService';
import { sessionService } from '../services/sessionService';
import { SessionProvider } from '../session/SessionProvider';
import { ACTIVE_ID, activeCalendar, archivedCalendar, sessionOf } from '../testSupport/dining';
import { wcagViolations } from '../testSupport/wcag';
import { DiningCalendarPage } from './DiningCalendarPage';

const texts = es.dining;
const day = (date: string) => screen.getByRole('button', { name: new RegExp(`, ${date}$`, 'u') });

function Probe() {
  const location = useLocation();
  return (
    <output data-testid="probe">
      {JSON.stringify({ path: location.pathname, state: location.state as unknown })}
    </output>
  );
}

describe('DiningCalendarPage', () => {
  let refresh: MockInstance<typeof sessionService.refresh>;
  let get: MockInstance<typeof diningCalendarsService.get>;
  let replaceClosedDays: MockInstance<typeof diningCalendarsService.replaceClosedDays>;
  let changePrice: MockInstance<typeof diningCalendarsService.changePrice>;
  let update: MockInstance<typeof diningCalendarsService.update>;
  let archive: MockInstance<typeof diningCalendarsService.archive>;

  beforeEach(() => {
    // Hoy es el 14 de diciembre de 2026: un cambio de precio se aplicaría desde el 15.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-14T10:00:00Z'));
    refresh = vi.spyOn(sessionService, 'refresh');
    refresh.mockResolvedValue({ status: 'authenticated', data: sessionOf('ADMIN') });
    get = vi.spyOn(diningCalendarsService, 'get');
    get.mockResolvedValue({ status: 'loaded', calendar: activeCalendar });
    replaceClosedDays = vi.spyOn(diningCalendarsService, 'replaceClosedDays');
    changePrice = vi.spyOn(diningCalendarsService, 'changePrice');
    update = vi.spyOn(diningCalendarsService, 'update');
    archive = vi.spyOn(diningCalendarsService, 'archive');
  });

  afterEach(async () => {
    vi.useRealTimers();
    for (const spy of [refresh, get, replaceClosedDays, changePrice, update, archive]) {
      spy.mockRestore();
    }
    await i18n.changeLanguage('es');
  });

  function renderPage(entry: InitialEntry = `/comedor/calendarios/${ACTIVE_ID}`, strict = false) {
    const tree = (
      <MemoryRouter initialEntries={[entry]}>
        <SessionProvider>
          <Routes>
            <Route path="/comedor/calendarios/:id" element={<DiningCalendarPage />} />
            <Route path="*" element={<Probe />} />
          </Routes>
        </SessionProvider>
      </MemoryRouter>
    );
    return render(strict ? <StrictMode>{tree}</StrictMode> : tree);
  }

  const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  const updated = (calendar: DiningCalendar) => ({ status: 'updated', calendar }) as const;

  describe('loading', () => {
    it('shows the calendar with its name, period and status as text', async () => {
      renderPage();

      expect(
        await screen.findByRole('heading', { level: 1, name: '2026-2027' }),
      ).toBeInTheDocument();
      expect(screen.getByText(/Del 8 sept 2026 al 22 jun 2027/u)).toBeInTheDocument();
      expect(screen.getByText(texts.status.active)).toBeInTheDocument();
    });

    it('names the link to the report «Informes»', async () => {
      renderPage();

      expect(await screen.findByRole('link', { name: 'Informes' })).toBeInTheDocument();
      expect(screen.queryByText(/Recuentos y coste/u)).toBeNull();
    });

    it('links to the report of the calendar, active or archived', async () => {
      const { unmount } = renderPage();
      expect(await screen.findByRole('link', { name: texts.report.link })).toHaveAttribute(
        'href',
        `/comedor/calendarios/${ACTIVE_ID}/informe`,
      );
      unmount();

      get.mockResolvedValue({ status: 'loaded', calendar: archivedCalendar });
      renderPage(`/comedor/calendarios/${archivedCalendar.id}`);
      expect(await screen.findByRole('link', { name: texts.report.link })).toHaveAttribute(
        'href',
        `/comedor/calendarios/${archivedCalendar.id}/informe`,
      );
    });

    it('asks for the calendar once even when StrictMode runs the effect twice', async () => {
      renderPage(`/comedor/calendarios/${ACTIVE_ID}`, true);
      await screen.findByRole('heading', { level: 1 });

      expect(get).toHaveBeenCalledTimes(1);
    });

    it('says the calendar does not exist on a 404', async () => {
      get.mockResolvedValue({ status: 'notFound' });
      renderPage();

      expect(await screen.findByText(texts.notFound)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: texts.backToDining })).toHaveAttribute(
        'href',
        '/comedor',
      );
    });

    it('offers to retry when it fails', async () => {
      get.mockResolvedValueOnce({ status: 'unavailable' });
      renderPage();

      expect(await screen.findByRole('alert')).toHaveTextContent(texts.loadError);
      await user().click(screen.getByRole('button', { name: texts.retry }));

      expect(
        await screen.findByRole('heading', { level: 1, name: '2026-2027' }),
      ).toBeInTheDocument();
      expect(get).toHaveBeenCalledTimes(2);
    });

    it('shows the notice left by the creation, as plain text', async () => {
      renderPage({
        pathname: `/comedor/calendarios/${ACTIVE_ID}`,
        state: { diningCreated: '<i>2026-2027</i>' },
      });

      expect(await screen.findByText('Calendario «<i>2026-2027</i>» creado')).toBeInTheDocument();
    });
  });

  describe('closed days', () => {
    it('shows the saved days as pressed and keeps «Guardar los días» disabled without changes', async () => {
      renderPage();
      await screen.findByRole('heading', { level: 1 });

      expect(day('12 de octubre de 2026')).toHaveAttribute('aria-pressed', 'true');
      expect(day('13 de octubre de 2026')).toHaveAttribute('aria-pressed', 'false');
      expect(screen.getByRole('button', { name: texts.calendar.days.save })).toBeDisabled();
      expect(screen.getByText('1 día laborable sin comedor')).toBeInTheDocument();
    });

    it('marks and unmarks single days, and sends the whole set when saving', async () => {
      replaceClosedDays.mockResolvedValue(
        updated({ ...activeCalendar, closedDays: ['2026-10-09', '2026-12-24'] }),
      );
      const u = user();
      renderPage();
      await screen.findByRole('heading', { level: 1 });

      await u.click(day('24 de diciembre de 2026'));
      await u.click(day('9 de octubre de 2026'));
      await u.click(day('12 de octubre de 2026'));
      expect(screen.getByText(/2 días laborables sin comedor · Hay cambios/u)).toBeInTheDocument();
      await u.click(screen.getByRole('button', { name: texts.calendar.days.save }));

      expect(replaceClosedDays).toHaveBeenCalledExactlyOnceWith(expect.any(Function), ACTIVE_ID, [
        '2026-10-09',
        '2026-12-24',
      ]);
      expect(await screen.findByText(texts.calendar.days.saved)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: texts.calendar.days.save })).toBeDisabled();
    });

    it('discards the changes', async () => {
      const u = user();
      renderPage();
      await screen.findByRole('heading', { level: 1 });

      await u.click(day('24 de diciembre de 2026'));
      await u.click(screen.getByRole('button', { name: texts.calendar.days.discard }));

      expect(day('24 de diciembre de 2026')).toHaveAttribute('aria-pressed', 'false');
      expect(replaceClosedDays).not.toHaveBeenCalled();
    });

    it('marks the working days of a range only, Christmas included', async () => {
      const u = user();
      renderPage();
      await screen.findByRole('heading', { level: 1 });

      await u.type(screen.getByLabelText(texts.calendar.range.from), '2026-12-21');
      await u.type(screen.getByLabelText(texts.calendar.range.to), '2027-01-06');
      await u.click(screen.getByRole('button', { name: texts.calendar.range.mark }));

      expect(day('21 de diciembre de 2026')).toHaveAttribute('aria-pressed', 'true');
      expect(day('6 de enero de 2027')).toHaveAttribute('aria-pressed', 'true');
      expect(day('25 de diciembre de 2026')).toHaveAttribute('aria-pressed', 'true');
      // 13 días laborables de Navidad más el 12 de octubre ya marcado.
      expect(screen.getByText(/14 días laborables sin comedor/u)).toBeInTheDocument();

      await u.click(screen.getByRole('button', { name: texts.calendar.range.unmark }));
      expect(day('25 de diciembre de 2026')).toHaveAttribute('aria-pressed', 'false');
    });

    it.each([
      ['2027-01-06', '2026-12-21', texts.fieldErrors.to.INVALID_RANGE],
      ['2026-08-01', '2026-12-21', texts.fieldErrors.from.OUT_OF_RANGE],
      ['2026-12-21', '2027-07-01', texts.fieldErrors.to.OUT_OF_RANGE],
    ])('rejects the range %s to %s in the client', async (from, to, message) => {
      const u = user();
      renderPage();
      await screen.findByRole('heading', { level: 1 });

      await u.type(screen.getByLabelText(texts.calendar.range.from), from);
      await u.type(screen.getByLabelText(texts.calendar.range.to), to);
      await u.click(screen.getByRole('button', { name: texts.calendar.range.mark }));

      expect(screen.getByText(message)).toBeInTheDocument();
      expect(screen.getByText('1 día laborable sin comedor')).toBeInTheDocument();
    });

    it('asks for the dates of an empty range', async () => {
      const u = user();
      renderPage();
      await screen.findByRole('heading', { level: 1 });

      await u.click(screen.getByRole('button', { name: texts.calendar.range.mark }));

      expect(screen.getByText(texts.fieldErrors.from.REQUIRED)).toBeInTheDocument();
      expect(screen.getByLabelText(texts.calendar.range.from)).toHaveFocus();
    });

    it('keeps what was marked and says so when saving fails', async () => {
      replaceClosedDays.mockResolvedValue({ status: 'unavailable' });
      const u = user();
      renderPage();
      await screen.findByRole('heading', { level: 1 });

      await u.click(day('24 de diciembre de 2026'));
      await u.click(screen.getByRole('button', { name: texts.calendar.days.save }));

      expect(await screen.findByRole('alert')).toHaveTextContent(texts.calendar.saveError);
      expect(day('24 de diciembre de 2026')).toHaveAttribute('aria-pressed', 'true');
    });

    it('sends only once on a double click of the save button', async () => {
      let finish: (
        value: Awaited<ReturnType<typeof diningCalendarsService.replaceClosedDays>>,
      ) => void = () => {
        return;
      };
      replaceClosedDays.mockReturnValue(
        new Promise((resolve) => {
          finish = resolve;
        }),
      );
      const u = user();
      renderPage();
      await screen.findByRole('heading', { level: 1 });

      await u.click(day('24 de diciembre de 2026'));
      await u.dblClick(screen.getByRole('button', { name: texts.calendar.days.save }));

      expect(replaceClosedDays).toHaveBeenCalledTimes(1);
      finish({ status: 'unavailable' });
      await screen.findByRole('alert');
    });
  });

  describe('price', () => {
    it('lists the price tiers with their date, in euros', async () => {
      renderPage();
      await screen.findByRole('heading', { level: 1 });

      const tiers = within(screen.getByRole('list', { name: texts.calendar.price.tiers }));
      expect(tiers.getAllByRole('listitem')).toHaveLength(2);
      expect(tiers.getByText(/Desde el 8 sept 2026/u)).toBeInTheDocument();
      expect(tiers.getByText(/6,50/u)).toBeInTheDocument();
      expect(tiers.getByText(/7,00/u)).toBeInTheDocument();
    });

    it('says from which day the new price will apply', async () => {
      renderPage();
      await screen.findByRole('heading', { level: 1 });

      expect(screen.getByText('Se aplicará desde el 15 dic 2026')).toBeInTheDocument();
    });

    it('sends the new price in cents and shows the new tier', async () => {
      changePrice.mockResolvedValue(
        updated({
          ...activeCalendar,
          prices: [...activeCalendar.prices, { effectiveFrom: '2026-12-15', priceCents: 720 }],
        }),
      );
      const u = user();
      renderPage();
      await screen.findByRole('heading', { level: 1 });

      await u.type(screen.getByLabelText(texts.calendar.price.newPrice), '7,2');
      await u.click(screen.getByRole('button', { name: texts.calendar.price.submit }));

      expect(changePrice).toHaveBeenCalledExactlyOnceWith(expect.any(Function), ACTIVE_ID, 720);
      expect(
        await screen.findByText('Precio cambiado: se aplica desde el 15 dic 2026'),
      ).toBeInTheDocument();
      expect(screen.getByText(/7,20/u)).toBeInTheDocument();
    });

    it('rejects an invalid price in the client', async () => {
      const u = user();
      renderPage();
      await screen.findByRole('heading', { level: 1 });

      await u.type(screen.getByLabelText(texts.calendar.price.newPrice), '100');
      await u.click(screen.getByRole('button', { name: texts.calendar.price.submit }));

      expect(screen.getByText(texts.fieldErrors.price.OUT_OF_RANGE)).toBeInTheDocument();
      expect(changePrice).not.toHaveBeenCalled();
    });

    it('does not offer to change the price once the period has ended', async () => {
      vi.setSystemTime(new Date('2027-06-22T10:00:00Z'));
      renderPage();
      await screen.findByRole('heading', { level: 1 });

      expect(screen.getByText(texts.calendar.price.periodEnded)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: texts.calendar.price.submit })).toBeDisabled();
    });
  });

  describe('data', () => {
    it('keeps «Guardar los datos» disabled until something changes', async () => {
      const u = user();
      renderPage();
      await screen.findByRole('heading', { level: 1 });

      const save = screen.getByRole('button', { name: texts.calendar.data.submit });
      expect(save).toBeDisabled();
      await u.type(screen.getByLabelText(texts.calendar.data.name), ' B');
      expect(save).toBeEnabled();
    });

    it('sends only the fields that changed', async () => {
      update.mockResolvedValue(updated({ ...activeCalendar, startDate: '2026-09-01' }));
      const u = user();
      renderPage();
      await screen.findByRole('heading', { level: 1 });

      const start = screen.getByLabelText(texts.calendar.data.startDate);
      await u.clear(start);
      await u.type(start, '2026-09-01');
      await u.click(screen.getByRole('button', { name: texts.calendar.data.submit }));

      expect(update).toHaveBeenCalledExactlyOnceWith(expect.any(Function), ACTIVE_ID, {
        startDate: '2026-09-01',
      });
      expect(await screen.findByText(texts.calendar.data.saved)).toBeInTheDocument();
    });

    it('warns of the closed days that will be dropped by a shorter period', async () => {
      const u = user();
      renderPage();
      await screen.findByRole('heading', { level: 1 });

      const start = screen.getByLabelText(texts.calendar.data.startDate);
      await u.clear(start);
      await u.type(start, '2026-10-13');

      expect(
        screen.getByText('Se borrará 1 día sin comedor que queda fuera del nuevo periodo.'),
      ).toBeInTheDocument();
    });

    it('checks the period in the client', async () => {
      const u = user();
      renderPage();
      await screen.findByRole('heading', { level: 1 });

      const end = screen.getByLabelText(texts.calendar.data.endDate);
      await u.clear(end);
      await u.type(end, '2028-01-01');
      await u.click(screen.getByRole('button', { name: texts.calendar.data.submit }));

      expect(screen.getByText(texts.fieldErrors.endDate.TOO_LONG)).toBeInTheDocument();
      expect(update).not.toHaveBeenCalled();
    });

    it('marks the name when another calendar already uses it', async () => {
      update.mockResolvedValue({ status: 'alreadyExists' });
      const u = user();
      renderPage();
      await screen.findByRole('heading', { level: 1 });

      await u.type(screen.getByLabelText(texts.calendar.data.name), 'x');
      await u.click(screen.getByRole('button', { name: texts.calendar.data.submit }));

      expect(await screen.findByText(texts.fieldErrors.name.DUPLICATE)).toBeInTheDocument();
      expect(screen.getByLabelText(texts.calendar.data.name)).toHaveFocus();
    });
  });

  describe('archiving', () => {
    it('asks for confirmation with the focus on «Cancelar» and archives after confirming', async () => {
      archive.mockResolvedValue(
        updated({ ...activeCalendar, archivedAt: '2026-12-14T10:00:00.000Z' }),
      );
      const u = user();
      renderPage();
      await screen.findByRole('heading', { level: 1 });

      await u.click(screen.getByRole('button', { name: texts.calendar.archive.button }));
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByRole('button', { name: texts.archiveModal.cancel })).toHaveFocus();
      expect(archive).not.toHaveBeenCalled();
      await u.click(within(dialog).getByRole('button', { name: texts.archiveModal.confirm }));

      expect(archive).toHaveBeenCalledExactlyOnceWith(expect.any(Function), ACTIVE_ID, false);
      expect(JSON.parse((await screen.findByTestId('probe')).textContent ?? '')).toEqual({
        path: '/comedor',
        state: { diningArchived: '2026-2027' },
      });
    });

    it('does nothing when the dialog is cancelled', async () => {
      const u = user();
      renderPage();
      await screen.findByRole('heading', { level: 1 });

      await u.click(screen.getByRole('button', { name: texts.calendar.archive.button }));
      await u.click(
        within(await screen.findByRole('dialog')).getByRole('button', {
          name: texts.archiveModal.cancel,
        }),
      );

      expect(archive).not.toHaveBeenCalled();
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
    });

    it('keeps the dialog open with an error when archiving fails', async () => {
      archive.mockResolvedValue({ status: 'unavailable' });
      const u = user();
      renderPage();
      await screen.findByRole('heading', { level: 1 });

      await u.click(screen.getByRole('button', { name: texts.calendar.archive.button }));
      const dialog = await screen.findByRole('dialog');
      await u.click(within(dialog).getByRole('button', { name: texts.archiveModal.confirm }));

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(texts.archiveModal.error);
    });

    describe('with days of dining without a list', () => {
      const withDays = {
        ...activeCalendar,
        daysWithoutList: ['2026-11-03', '2026-11-04'],
      };

      it('lists the days, asks to archive anyway and sends the confirmation', async () => {
        get.mockResolvedValue({ status: 'loaded', calendar: withDays });
        archive.mockResolvedValue(updated({ ...withDays, archivedAt: '2026-12-14T10:00:00.000Z' }));
        const u = user();
        renderPage();
        await screen.findByRole('heading', { level: 1 });

        await u.click(screen.getByRole('button', { name: texts.calendar.archive.button }));
        const dialog = await screen.findByRole('dialog');

        expect(
          within(dialog).getByRole('heading', { name: texts.archiveModal.daysTitle }),
        ).toBeInTheDocument();
        expect(within(dialog).getAllByRole('listitem')).toHaveLength(2);
        expect(
          within(dialog).queryByRole('button', { name: texts.archiveModal.confirm }),
        ).toBeNull();
        await u.click(
          within(dialog).getByRole('button', { name: texts.archiveModal.confirmWithDays }),
        );

        expect(archive).toHaveBeenCalledExactlyOnceWith(expect.any(Function), ACTIVE_ID, true);
        expect(await screen.findByTestId('probe')).toBeInTheDocument();
      });

      it('names ten days and summarises the rest', async () => {
        const many = Array.from(
          { length: 14 },
          (_, index) => `2026-11-${String(index + 2).padStart(2, '0')}`,
        );
        get.mockResolvedValue({
          status: 'loaded',
          calendar: { ...activeCalendar, daysWithoutList: many },
        });
        const u = user();
        renderPage();
        await screen.findByRole('heading', { level: 1 });

        await u.click(screen.getByRole('button', { name: texts.calendar.archive.button }));
        const dialog = await screen.findByRole('dialog');

        expect(within(dialog).getAllByRole('listitem')).toHaveLength(11);
        expect(within(dialog).getByText('y 4 más')).toBeInTheDocument();
      });

      it('shows the updated days when the server finds new ones after the page was loaded', async () => {
        archive.mockResolvedValue({ status: 'daysWithoutList' });
        const u = user();
        renderPage();
        await screen.findByRole('heading', { level: 1 });
        await u.click(screen.getByRole('button', { name: texts.calendar.archive.button }));
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).queryByTestId('archive-days')).toBeNull();
        get.mockResolvedValue({ status: 'loaded', calendar: withDays });

        await u.click(within(dialog).getByRole('button', { name: texts.archiveModal.confirm }));

        expect(await within(dialog).findByRole('alert')).toHaveTextContent(
          texts.archiveModal.daysChanged,
        );
        expect(await within(dialog).findByTestId('archive-days')).toBeInTheDocument();
        expect(within(dialog).getAllByRole('listitem')).toHaveLength(2);
        expect(screen.getByRole('dialog')).toBe(dialog);
      });
    });
  });

  describe('days with a saved list', () => {
    it('names the days that already have a list and keeps the marks, saving nothing else', async () => {
      replaceClosedDays.mockResolvedValue({
        status: 'validationError',
        details: [{ field: 'closedDays[1]', code: 'NOT_ALLOWED' }],
      });
      const u = user();
      renderPage();
      await screen.findByRole('heading', { level: 1 });
      const grid = screen.getAllByRole('button', { pressed: false });
      // Se marcan dos días laborables; el servidor rechaza el segundo en orden de fecha.
      await u.click(grid[0] as HTMLElement);
      await u.click(grid[1] as HTMLElement);
      await u.click(screen.getByRole('button', { name: texts.calendar.days.save }));

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(
        /No se pueden marcar sin comedor estos días porque ya tienen lista: /u,
      );
      expect(screen.getAllByRole('button', { pressed: true }).length).toBeGreaterThanOrEqual(2);
      expect(screen.getByRole('button', { name: texts.calendar.days.save })).toBeEnabled();
    });
  });

  describe('period with saved lists', () => {
    it('explains under the field that a list is left outside the new period', async () => {
      update.mockResolvedValue({
        status: 'validationError',
        details: [{ field: 'endDate', code: 'NOT_ALLOWED' }],
      });
      const u = user();
      renderPage();
      await screen.findByRole('heading', { level: 1 });
      const end = screen.getByLabelText(texts.calendar.data.endDate);
      await u.clear(end);
      await u.type(end, '2027-03-01');
      await u.click(screen.getByRole('button', { name: texts.calendar.data.submit }));

      expect(await screen.findByText(texts.fieldErrors.endDate.NOT_ALLOWED)).toBeInTheDocument();
      expect(end).toHaveFocus();
    });
  });

  describe('archived calendar', () => {
    beforeEach(() => {
      get.mockResolvedValue({ status: 'loaded', calendar: archivedCalendar });
    });

    it('shows days and prices without any editing control', async () => {
      renderPage();

      expect(
        await screen.findByRole('heading', { level: 1, name: '2025-2026' }),
      ).toBeInTheDocument();
      expect(screen.getByText(texts.status.archived)).toBeInTheDocument();
      expect(screen.getByText(texts.calendar.archivedBanner)).toBeInTheDocument();
      expect(screen.getByText(/24 de diciembre de 2025\. Sin comedor/u)).toBeInTheDocument();
      expect(screen.getByText(/6,00/u)).toBeInTheDocument();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    });
  });

  describe('conflicts', () => {
    it('reloads the calendar and warns when it was archived while editing', async () => {
      replaceClosedDays.mockResolvedValue({ status: 'archived' });
      const u = user();
      renderPage();
      await screen.findByRole('heading', { level: 1 });
      get.mockResolvedValue({ status: 'loaded', calendar: archivedCalendar });

      await u.click(day('24 de diciembre de 2026'));
      await u.click(screen.getByRole('button', { name: texts.calendar.days.save }));

      expect(await screen.findByText(texts.calendar.archivedConflict)).toBeInTheDocument();
      expect(await screen.findByText(texts.calendar.archivedBanner)).toBeInTheDocument();
      expect(get).toHaveBeenCalledTimes(2);
    });

    it('shows the page of a calendar that no longer exists on a 404 when saving', async () => {
      changePrice.mockResolvedValue({ status: 'notFound' });
      const u = user();
      renderPage();
      await screen.findByRole('heading', { level: 1 });

      await u.type(screen.getByLabelText(texts.calendar.price.newPrice), '7');
      await u.click(screen.getByRole('button', { name: texts.calendar.price.submit }));

      expect(await screen.findByText(texts.notFound)).toBeInTheDocument();
    });
  });

  it('has no accessibility violations', async () => {
    const { container } = renderPage();
    await screen.findByRole('heading', { level: 1 });

    expect(await wcagViolations(container)).toEqual([]);
  });

  it('has no accessibility violations when archived', async () => {
    get.mockResolvedValue({ status: 'loaded', calendar: archivedCalendar });
    const { container } = renderPage();
    await screen.findByRole('heading', { level: 1 });

    expect(await wcagViolations(container)).toEqual([]);
  });
});
