import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import es from '../i18n/es.json';
import i18n from '../i18n/i18n';
import {
  diningDriveExportService,
  type DiningDriveExportOutcome,
} from '../services/diningDriveExportService';
import { diningReportsService, type DiningReport } from '../services/diningReportsService';
import { googleDriveService, type GoogleDriveOutcome } from '../services/googleDriveService';
import { sessionService } from '../services/sessionService';
import { SessionProvider } from '../session/SessionProvider';
import {
  ACTIVE_ID,
  CLASS_A_ID,
  CLASS_B_ID,
  classListOf,
  classMonthOf,
  reportOf,
  sessionOf,
} from '../testSupport/dining';
import { installMatchMedia, type MatchMediaControl } from '../testSupport/matchMedia';
import { wcagViolations } from '../testSupport/wcag';
import { downloadFile } from '../utils/download';
import { DiningReportPage } from './DiningReportPage';

vi.mock('../utils/download', () => ({ downloadFile: vi.fn() }));

const texts = es.dining.report;
const drive = texts.drive;

const connected: GoogleDriveOutcome = {
  status: 'loaded',
  connection: {
    status: 'CONNECTED',
    accountEmail: 'colegio@example.com',
    folder: { id: 'folder-1', name: 'Comedor' },
    connectedAt: '2026-12-25T10:00:00.000Z',
  },
};

/** La conexión con un estado dado (sin cuenta ni carpeta salvo `CONNECTED`). */
function connectionOutcome(
  status: 'NOT_CONFIGURED' | 'DISCONNECTED' | 'INVALID',
): GoogleDriveOutcome {
  return {
    status: 'loaded',
    connection: { status, accountEmail: null, folder: null, connectedAt: null },
  };
}

const exportedDay: DiningDriveExportOutcome = {
  status: 'exported',
  export: {
    date: '2026-11-12',
    spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/sheet-1/edit',
    rowCount: 2,
    createdSpreadsheet: true,
  },
};

/** El informe de un rango: los mismos días del informe de ejemplo que caen dentro. */
function rangeOf(from: string, to: string, overrides: Partial<DiningReport> = {}): DiningReport {
  const base = reportOf();
  const days = base.days
    .filter((day) => day.date >= from && day.date <= to)
    .map((day) =>
      from === to
        ? {
            ...day,
            classes: [
              {
                classId: CLASS_A_ID,
                className: 'A',
                courseName: '1º Primaria',
                listed: day.status !== 'NO_LIST',
                attendees: day.attendees,
                costCents: day.costCents,
              },
              {
                classId: 'class-b',
                className: 'B',
                courseName: '1º Primaria',
                listed: false,
                attendees: 0,
                costCents: 0,
              },
            ],
            mealTypes: [],
          }
        : day,
    );
  return {
    ...base,
    from,
    to,
    days,
    upToToday: from <= base.today && base.today <= to,
    ...overrides,
  };
}

function Where() {
  const location = useLocation();
  return <output data-testid="where">{`${location.pathname}${location.search}`}</output>;
}

describe('DiningReportPage', () => {
  let refresh: MockInstance<typeof sessionService.refresh>;
  let get: MockInstance<typeof diningReportsService.get>;
  let getClassList: MockInstance<typeof diningReportsService.getClassList>;
  let getClassMonth: MockInstance<typeof diningReportsService.getClassMonth>;
  let getConnection: MockInstance<typeof googleDriveService.get>;
  let exportDay: MockInstance<typeof diningDriveExportService.exportDay>;
  let media: MatchMediaControl;

  beforeEach(() => {
    media = installMatchMedia(1280);
    refresh = vi.spyOn(sessionService, 'refresh');
    refresh.mockResolvedValue({ status: 'authenticated', data: sessionOf('ADMIN') });
    get = vi.spyOn(diningReportsService, 'get');
    // Sin rango, el calendario completo; con rango, ese rango.
    get.mockImplementation((_fetch, _id, range) =>
      Promise.resolve({
        status: 'loaded',
        report: range
          ? rangeOf(range.from, range.to)
          : rangeOf('2026-09-08', '2027-06-22', { upToToday: true }),
      }),
    );
    getClassList = vi.spyOn(diningReportsService, 'getClassList');
    getClassList.mockResolvedValue({ status: 'loaded', classList: classListOf() });
    getClassMonth = vi.spyOn(diningReportsService, 'getClassMonth');
    getClassMonth.mockResolvedValue({ status: 'loaded', classMonth: classMonthOf() });
    getConnection = vi.spyOn(googleDriveService, 'get');
    getConnection.mockResolvedValue(connected);
    exportDay = vi.spyOn(diningDriveExportService, 'exportDay');
    exportDay.mockResolvedValue(exportedDay);
    vi.mocked(downloadFile).mockReset();
  });

  afterEach(async () => {
    getConnection.mockRestore();
    exportDay.mockRestore();
    media.restore();
    refresh.mockRestore();
    get.mockRestore();
    getClassList.mockRestore();
    getClassMonth.mockRestore();
    await i18n.changeLanguage('es');
  });

  function renderPage(search = '', strict = false) {
    const tree = (
      <MemoryRouter initialEntries={[`/comedor/calendarios/${ACTIVE_ID}/informe${search}`]}>
        <SessionProvider>
          <Routes>
            <Route
              path="/comedor/calendarios/:id/informe"
              element={
                <>
                  <DiningReportPage />
                  <Where />
                </>
              }
            />
            <Route path="*" element={<Where />} />
          </Routes>
        </SessionProvider>
      </MemoryRouter>
    );
    return render(strict ? <StrictMode>{tree}</StrictMode> : tree);
  }

  const where = () => screen.getByTestId('where').textContent;

  describe('the calendar tab by month', () => {
    it('shows the days grouped by month, folded, with no request per month', async () => {
      renderPage('?vista=calendario');

      const button = await screen.findByRole('button', {
        name: 'Ver los días de noviembre de 2026',
      });
      expect(button).toHaveAttribute('aria-expanded', 'false');
      expect(screen.getByRole('rowheader', { name: 'Noviembre de 2026' })).toBeInTheDocument();
      expect(screen.queryByRole('columnheader', { name: texts.tables.date })).toBeNull();
      expect(get).toHaveBeenCalledTimes(1);
    });

    it('expands a month with its days', async () => {
      renderPage('?vista=calendario');
      const user = userEvent.setup();

      await user.click(
        await screen.findByRole('button', { name: 'Ver los días de noviembre de 2026' }),
      );

      expect(screen.getByRole('columnheader', { name: texts.tables.date })).toBeInTheDocument();
      expect(screen.getAllByText(texts.status.NO_LIST).length).toBeGreaterThan(0);
    });

    it('keeps the month tab with its days, not grouped', async () => {
      renderPage('?vista=mes&mes=2026-11');

      expect(
        await screen.findByRole('columnheader', { name: texts.tables.date }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Ver los días de/u })).toBeNull();
    });

    it('folds every month again after going to another tab and back', async () => {
      renderPage('?vista=calendario');
      const user = userEvent.setup();
      await user.click(
        await screen.findByRole('button', { name: 'Ver los días de noviembre de 2026' }),
      );

      await user.click(screen.getByRole('link', { name: texts.tabs.month }));
      await screen.findByRole('columnheader', { name: texts.tables.date });
      await user.click(screen.getByRole('link', { name: texts.tabs.calendar }));

      expect(
        await screen.findByRole('button', { name: 'Ver los días de noviembre de 2026' }),
      ).toHaveAttribute('aria-expanded', 'false');
    });

    it('exports the calendar by month and the month by day', async () => {
      const user = userEvent.setup();
      const { unmount } = renderPage('?vista=calendario');
      await screen.findByRole('button', { name: 'Ver los días de noviembre de 2026' });

      await user.click(screen.getByRole('button', { name: texts.export.button }));

      const calendarFile = vi.mocked(downloadFile).mock.calls[0]?.[0];
      expect(calendarFile?.content).toContain(`<caption>${texts.months.title}</caption>`);
      expect(calendarFile?.content).not.toContain(`<caption>${texts.tables.daysTitle}</caption>`);
      unmount();

      renderPage('?vista=mes&mes=2026-11');
      await screen.findByRole('columnheader', { name: texts.tables.date });
      await user.click(screen.getByRole('button', { name: texts.export.button }));

      const monthFile = vi.mocked(downloadFile).mock.calls[1]?.[0];
      expect(monthFile?.content).toContain(`<caption>${texts.tables.daysTitle}</caption>`);
      expect(monthFile?.content).not.toContain(`<caption>${texts.months.title}</caption>`);
    });
  });

  describe('the students of a class of the day', () => {
    const toggleOf = (name: string) => screen.findByRole('button', { name });

    it('has a button to expand each class with a list, folded at first and without asking for any student', async () => {
      renderPage('?vista=dia&fecha=2026-11-12');

      const button = await toggleOf('Ver alumnos de 1º Primaria A');
      expect(button).toHaveAttribute('aria-expanded', 'false');
      expect(button).toHaveAttribute('aria-controls');
      expect(screen.queryByRole('button', { name: 'Ver alumnos de 1º Primaria B' })).toBeNull();
      expect(getClassList).not.toHaveBeenCalled();
    });

    it('asks for the students of that class and day when it is expanded, once, and shows them', async () => {
      renderPage('?vista=dia&fecha=2026-11-12');
      const user = userEvent.setup();

      await user.click(await toggleOf('Ver alumnos de 1º Primaria A'));

      expect(await screen.findByText('García López, Ana')).toBeInTheDocument();
      expect(getClassList).toHaveBeenCalledTimes(1);
      expect(getClassList).toHaveBeenCalledWith(
        expect.any(Function),
        ACTIVE_ID,
        CLASS_A_ID,
        '2026-11-12',
      );
      await user.click(await toggleOf('Ver alumnos de 1º Primaria A'));
      await user.click(await toggleOf('Ver alumnos de 1º Primaria A'));
      expect(getClassList).toHaveBeenCalledTimes(1);
    });

    it('lets several classes be open at once', async () => {
      get.mockImplementation((_fetch, _id, range) => {
        const base = rangeOf(range?.from ?? '2026-09-08', range?.to ?? '2027-06-22');
        const day = base.days[0];
        return Promise.resolve({
          status: 'loaded',
          report: range
            ? {
                ...base,
                days: day
                  ? [
                      {
                        ...day,
                        classes: day.classes?.map((row) => ({ ...row, listed: true })) ?? null,
                      },
                    ]
                  : [],
              }
            : base,
        });
      });
      renderPage('?vista=dia&fecha=2026-11-12');
      const user = userEvent.setup();

      await user.click(await toggleOf('Ver alumnos de 1º Primaria A'));
      await user.click(await toggleOf('Ver alumnos de 1º Primaria B'));

      expect(await toggleOf('Ver alumnos de 1º Primaria A')).toHaveAttribute(
        'aria-expanded',
        'true',
      );
      expect(await toggleOf('Ver alumnos de 1º Primaria B')).toHaveAttribute(
        'aria-expanded',
        'true',
      );
      expect(getClassList).toHaveBeenCalledTimes(2);
    });

    it('folds every class and asks again when the day changes', async () => {
      renderPage('?vista=dia&fecha=2026-11-12');
      const user = userEvent.setup();
      await user.click(await toggleOf('Ver alumnos de 1º Primaria A'));
      await screen.findByText('García López, Ana');

      fireEvent.change(screen.getByLabelText(texts.dayLabel), {
        target: { value: '2026-11-09' },
      });

      await waitFor(() => {
        expect(screen.getByLabelText(texts.dayLabel)).toHaveValue('2026-11-09');
      });
      const button = await toggleOf('Ver alumnos de 1º Primaria A');
      await waitFor(() => {
        expect(button).toHaveAttribute('aria-expanded', 'false');
      });
      expect(screen.queryByText('García López, Ana')).toBeNull();
      await user.click(button);
      await waitFor(() => {
        expect(getClassList).toHaveBeenLastCalledWith(
          expect.any(Function),
          ACTIVE_ID,
          CLASS_A_ID,
          '2026-11-09',
        );
      });
      expect(getClassList).toHaveBeenCalledTimes(2);
    });

    it('keeps the rest of the report when the students fail to load', async () => {
      getClassList.mockResolvedValue({ status: 'unavailable' });
      renderPage('?vista=dia&fecha=2026-11-12');

      await userEvent.setup().click(await toggleOf('Ver alumnos de 1º Primaria A'));

      expect(await screen.findByText(texts.classList.loadError)).toBeInTheDocument();
      expect(screen.getByTestId('dining-report-attendees')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: texts.export.button })).toBeInTheDocument();
    });

    it('does not offer the students in the month or the calendar tab', async () => {
      renderPage('?vista=mes');

      await screen.findByTestId('dining-report-attendees');

      expect(screen.queryByRole('button', { name: /Ver alumnos de/u })).toBeNull();
    });
  });

  describe('export to Google Drive', () => {
    const driveButton = () => screen.findByRole('button', { name: drive.button });

    it('shows «Exportar a Google Drive» next to «Exportar a HTML» in the day tab, with its hint', async () => {
      renderPage('?vista=dia&fecha=2026-11-12');

      const button = await driveButton();
      expect(button).toBeEnabled();
      expect(button).toHaveAccessibleDescription(drive.hint);
      expect(screen.getByRole('button', { name: texts.export.button })).toBeEnabled();
      expect(button.parentElement?.parentElement).toBe(
        screen.getByRole('button', { name: texts.export.button }).parentElement,
      );
    });

    it('is not in the month and calendar tabs', async () => {
      renderPage('?vista=mes&mes=2026-11');
      await screen.findByRole('button', { name: texts.export.button });

      expect(screen.queryByRole('button', { name: drive.button })).not.toBeInTheDocument();
    });

    it('is not in the calendar tab', async () => {
      renderPage('?vista=calendario');
      await screen.findByRole('button', { name: texts.export.button });

      expect(screen.queryByRole('button', { name: drive.button })).not.toBeInTheDocument();
    });

    it('reads the connection once, also with StrictMode, and not again when the day changes', async () => {
      renderPage('?vista=dia&fecha=2026-11-12', true);
      await driveButton();

      fireEvent.change(screen.getByLabelText(texts.dayLabel), { target: { value: '2026-11-09' } });
      await waitFor(() => {
        expect(screen.getByLabelText(texts.dayLabel)).toHaveValue('2026-11-09');
      });

      expect(getConnection).toHaveBeenCalledTimes(1);
    });

    it('is not shown while the connection is being read', async () => {
      getConnection.mockReturnValue(new Promise(() => undefined));
      renderPage('?vista=dia&fecha=2026-11-12');

      expect(await screen.findByRole('button', { name: texts.export.button })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: drive.button })).not.toBeInTheDocument();
    });

    it('is not shown when the deployment has no Google', async () => {
      getConnection.mockResolvedValue(connectionOutcome('NOT_CONFIGURED'));
      renderPage('?vista=dia&fecha=2026-11-12');
      await screen.findByRole('button', { name: texts.export.button });

      await waitFor(() => {
        expect(getConnection).toHaveBeenCalled();
      });
      expect(screen.queryByRole('button', { name: drive.button })).not.toBeInTheDocument();
    });

    it.each<[string, GoogleDriveOutcome]>([
      ['not connected', connectionOutcome('DISCONNECTED')],
      [
        'connected without a folder',
        {
          status: 'loaded',
          connection: { ...connected.connection, folder: null },
        },
      ],
    ])('is disabled with the text and the link when %s', async (_name, outcome) => {
      getConnection.mockResolvedValue(outcome);
      renderPage('?vista=dia&fecha=2026-11-12');

      expect(await driveButton()).toBeDisabled();
      expect(screen.getByRole('link', { name: 'Configuración' })).toHaveAttribute(
        'href',
        '/configuracion',
      );
      expect(screen.getByText(/Conecta Google Drive en/u)).toBeInTheDocument();
    });

    it('is disabled with the message when the connection is no longer valid', async () => {
      getConnection.mockResolvedValue(connectionOutcome('INVALID'));
      renderPage('?vista=dia&fecha=2026-11-12');

      expect(await driveButton()).toBeDisabled();
      expect(screen.getByText(/La conexión con Google ya no es válida/u)).toBeInTheDocument();
    });

    it('stays enabled when the connection cannot be read: the export decides', async () => {
      getConnection.mockResolvedValue({ status: 'unavailable' });
      renderPage('?vista=dia&fecha=2026-11-12');

      expect(await driveButton()).toBeEnabled();
    });

    it('is disabled on a day without dining', async () => {
      renderPage('?vista=dia&fecha=2026-11-14');

      expect(await driveButton()).toBeDisabled();
    });

    it('exports the day that is shown and announces it with the link to the sheet', async () => {
      const user = userEvent.setup();
      renderPage('?vista=dia&fecha=2026-11-12');

      await user.click(await driveButton());

      expect(exportDay).toHaveBeenCalledExactlyOnceWith(
        expect.any(Function),
        ACTIVE_ID,
        '2026-11-12',
      );
      const status = await within(screen.getByTestId('dining-drive-export')).findByRole('status');
      expect(status).toHaveTextContent('Informe del 12/11/2026 exportado a Google Drive');
      expect(within(status).getByRole('link', { name: drive.openSheet })).toHaveAttribute(
        'href',
        'https://docs.google.com/spreadsheets/d/sheet-1/edit',
      );
    });

    it('removes the notice when another day is chosen and exports that one next', async () => {
      const user = userEvent.setup();
      renderPage('?vista=dia&fecha=2026-11-12');
      await user.click(await driveButton());
      await within(screen.getByTestId('dining-drive-export')).findByRole('status');

      fireEvent.change(screen.getByLabelText(texts.dayLabel), { target: { value: '2026-11-09' } });

      await waitFor(() => {
        expect(screen.getByLabelText(texts.dayLabel)).toHaveValue('2026-11-09');
      });
      await waitFor(() => {
        expect(
          within(screen.getByTestId('dining-drive-export')).queryByRole('status'),
        ).not.toBeInTheDocument();
      });
      expect(screen.queryByText(drive.openSheet)).not.toBeInTheDocument();
      await user.click(await driveButton());
      expect(exportDay).toHaveBeenLastCalledWith(expect.any(Function), ACTIVE_ID, '2026-11-09');
    });

    it('disables the button for good when Google rejects the permission while exporting', async () => {
      exportDay.mockResolvedValue({ status: 'connectionInvalid' });
      const user = userEvent.setup();
      renderPage('?vista=dia&fecha=2026-11-12');

      await user.click(await driveButton());

      await waitFor(() => {
        expect(screen.getByRole('button', { name: drive.button })).toBeDisabled();
      });
      expect(screen.getAllByText(/La conexión con Google ya no es válida/u).length).toBeGreaterThan(
        0,
      );
    });

    it('treats a 403 like the rest of the report', async () => {
      exportDay.mockResolvedValue({ status: 'forbidden' });
      const user = userEvent.setup();
      renderPage('?vista=dia&fecha=2026-11-12');

      await user.click(await driveButton());

      expect(await screen.findByRole('alert')).toHaveTextContent(texts.forbidden);
    });

    it('stays side by side without overflowing at 360 px, with no accessibility violations', async () => {
      media.setWidth(360);
      const { container } = renderPage('?vista=dia&fecha=2026-11-12');
      await driveButton();

      expect(await wcagViolations(container)).toEqual([]);
    });
  });

  describe('the order of the sections', () => {
    const heading = (name: string) => screen.findByRole('heading', { level: 2, name });
    const before = (first: HTMLElement, second: HTMLElement) =>
      Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

    it('puts «Clases» before «Días de comedor» in the month tab, as a table and at 360 px', async () => {
      const { unmount } = renderPage('?vista=mes&mes=2026-11');
      const classes = await heading(texts.tables.classesTitle);
      const days = await heading(texts.tables.daysTitle);
      expect(before(classes, days)).toBe(true);
      unmount();

      media.setWidth(360);
      renderPage('?vista=mes&mes=2026-11');
      expect(
        before(await heading(texts.tables.classesTitle), await heading(texts.tables.daysTitle)),
      ).toBe(true);
    });

    it('keeps «Días de comedor» before «Clases» in the calendar tab', async () => {
      renderPage('?vista=calendario');

      const days = await heading(texts.tables.daysTitle);
      const classes = await heading(texts.tables.classesTitle);

      expect(before(days, classes)).toBe(true);
    });

    it('keeps the order of the tables in the exported document of the month', async () => {
      renderPage('?vista=mes&mes=2026-11');
      const user = userEvent.setup();
      await heading(texts.tables.classesTitle);

      await user.click(screen.getByRole('button', { name: texts.export.button }));

      const content = vi.mocked(downloadFile).mock.calls[0]?.[0].content ?? '';
      expect(content.indexOf(`<caption>${texts.tables.daysTitle}</caption>`)).toBeGreaterThan(-1);
      expect(content.indexOf(`<caption>${texts.tables.daysTitle}</caption>`)).toBeLessThan(
        content.indexOf(`<caption>${texts.tables.classesTitle}</caption>`),
      );
    });

    it('folds every class again when the month changes, with the new order', async () => {
      renderPage('?vista=mes&mes=2026-11');
      const user = userEvent.setup();
      await user.click(
        await screen.findByRole('button', { name: 'Ver la asistencia de 1º Primaria A' }),
      );
      await screen.findByRole('table', { name: /asistencia de noviembre/u });

      await user.selectOptions(screen.getByLabelText(texts.monthLabel), '2026-10');

      await waitFor(() => {
        expect(where()).toContain('mes=2026-10');
      });
      expect(
        await screen.findByRole('button', { name: 'Ver la asistencia de 1º Primaria A' }),
      ).toHaveAttribute('aria-expanded', 'false');
      expect(
        before(await heading(texts.tables.classesTitle), await heading(texts.tables.daysTitle)),
      ).toBe(true);
    });
  });

  describe('the attendance grid of a class in the month tab', () => {
    const toggleOf = (name: string) => screen.findByRole('button', { name });

    it('offers a button on each class, folded at first and without asking for anything', async () => {
      renderPage('?vista=mes&mes=2026-11');

      const first = await toggleOf('Ver la asistencia de 1º Primaria A');
      const second = await toggleOf('Ver la asistencia de 1º Primaria B');

      expect(first).toHaveAttribute('aria-expanded', 'false');
      expect(second).toHaveAttribute('aria-expanded', 'false');
      expect(getClassMonth).not.toHaveBeenCalled();
    });

    it('asks for the class and the month when it is expanded, once, and shows the grid under its row', async () => {
      renderPage('?vista=mes&mes=2026-11');
      const user = userEvent.setup();

      await user.click(await toggleOf('Ver la asistencia de 1º Primaria A'));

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
      await user.click(await toggleOf('Ver la asistencia de 1º Primaria A'));
      await user.click(await toggleOf('Ver la asistencia de 1º Primaria A'));
      expect(getClassMonth).toHaveBeenCalledTimes(1);
    });

    it('lets several classes be open at once', async () => {
      renderPage('?vista=mes&mes=2026-11');
      const user = userEvent.setup();

      await user.click(await toggleOf('Ver la asistencia de 1º Primaria A'));
      await user.click(await toggleOf('Ver la asistencia de 1º Primaria B'));

      expect(
        await screen.findAllByRole('table', { name: /asistencia de noviembre/u }),
      ).toHaveLength(2);
      expect(getClassMonth).toHaveBeenCalledWith(
        expect.any(Function),
        ACTIVE_ID,
        CLASS_B_ID,
        '2026-11',
      );
    });

    it('folds every class and asks again when the month changes', async () => {
      renderPage('?vista=mes&mes=2026-11');
      const user = userEvent.setup();
      await user.click(await toggleOf('Ver la asistencia de 1º Primaria A'));
      await screen.findByRole('table', { name: /asistencia de noviembre/u });

      await user.selectOptions(screen.getByLabelText(texts.monthLabel), '2026-10');

      await waitFor(() => {
        expect(where()).toContain('mes=2026-10');
      });
      const button = await toggleOf('Ver la asistencia de 1º Primaria A');
      expect(button).toHaveAttribute('aria-expanded', 'false');
      await user.click(button);
      expect(getClassMonth).toHaveBeenLastCalledWith(
        expect.any(Function),
        ACTIVE_ID,
        CLASS_A_ID,
        '2026-10',
      );
    });

    it('keeps the rest of the report when the attendance fails to load', async () => {
      getClassMonth.mockResolvedValue({ status: 'unavailable' });
      renderPage('?vista=mes&mes=2026-11');

      await userEvent.setup().click(await toggleOf('Ver la asistencia de 1º Primaria A'));

      expect(await screen.findByText(texts.classMonth.loadError)).toBeInTheDocument();
      expect(screen.getByTestId('dining-report-attendees')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: texts.export.button })).toBeInTheDocument();
    });

    it('does not offer it in the calendar or the day tab', async () => {
      renderPage('?vista=calendario');
      await screen.findByTestId('dining-report-attendees');
      expect(screen.queryByRole('button', { name: /Ver la asistencia de/u })).toBeNull();
    });

    it('does not put the grids in the exported document of the month', async () => {
      renderPage('?vista=mes&mes=2026-11');
      const user = userEvent.setup();
      await user.click(await toggleOf('Ver la asistencia de 1º Primaria A'));
      await screen.findByRole('table', { name: /asistencia de noviembre/u });

      await user.click(screen.getByRole('button', { name: texts.export.button }));

      const content = vi.mocked(downloadFile).mock.calls[0]?.[0].content ?? '';
      expect(content).not.toContain('asistencia de noviembre');
      expect(content).not.toContain('Sin gluten');
    });

    it('offers it as a card at 360 px', async () => {
      media.setWidth(360);
      renderPage('?vista=mes&mes=2026-11');
      const user = userEvent.setup();

      await user.click(await toggleOf('Ver la asistencia de 1º Primaria A'));

      expect(
        await screen.findByRole('table', { name: /asistencia de noviembre/u }),
      ).toBeInTheDocument();
      expect(getClassMonth).toHaveBeenCalledTimes(1);
    });
  });

  it('is titled «Informes» under the «Comedor» eyebrow', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { level: 1, name: 'Informes' })).toBeInTheDocument();
    expect(screen.queryByText(/Recuentos y coste/u)).toBeNull();
  });

  describe('the day tab', () => {
    it('opens on today by default, asks for the calendar and for that day, and shows its classes with and without list', async () => {
      renderPage();

      expect(
        await screen.findByRole('heading', { name: new RegExp(texts.day.title, 'u') }),
      ).toBeInTheDocument();
      expect(get).toHaveBeenNthCalledWith(1, expect.any(Function), ACTIVE_ID);
      expect(get).toHaveBeenNthCalledWith(2, expect.any(Function), ACTIVE_ID, {
        from: '2026-11-12',
        to: '2026-11-12',
      });
      expect(screen.getByLabelText(texts.dayLabel)).toHaveValue('2026-11-12');
      const items = screen
        .getAllByRole('listitem')
        .filter((li) => li.textContent?.includes('1º Primaria'));
      expect(items).toHaveLength(2);
      expect(within(items[0] as HTMLElement).getByText(texts.day.listed)).toBeInTheDocument();
      expect(within(items[1] as HTMLElement).getByText(texts.day.notListed)).toBeInTheDocument();
      expect(screen.getByText(texts.status.PENDING)).toBeInTheDocument();
    });

    it('asks for the day of the address and for another one when the date changes', async () => {
      renderPage('?vista=dia&fecha=2026-11-10');
      expect(await screen.findByLabelText(texts.dayLabel)).toHaveValue('2026-11-10');
      await waitFor(() => {
        expect(get).toHaveBeenLastCalledWith(expect.any(Function), ACTIVE_ID, {
          from: '2026-11-10',
          to: '2026-11-10',
        });
      });
      expect(await screen.findByText(texts.status.INCOMPLETE)).toBeInTheDocument();

      const day = screen.getByLabelText(texts.dayLabel);
      fireEvent.change(day, { target: { value: '2026-11-09' } });

      await waitFor(() => {
        expect(where()).toContain('fecha=2026-11-09');
      });
      await waitFor(() => {
        expect(get).toHaveBeenLastCalledWith(expect.any(Function), ACTIVE_ID, {
          from: '2026-11-09',
          to: '2026-11-09',
        });
      });
    });

    it('ignores a date of the address that is outside the period', async () => {
      renderPage('?vista=dia&fecha=2030-01-01');

      expect(await screen.findByLabelText(texts.dayLabel)).toHaveValue('2026-11-12');
    });

    it('says there is no dining that day when the report has no days', async () => {
      get.mockImplementation((_fetch, _id, range) =>
        Promise.resolve({
          status: 'loaded',
          report: range
            ? { ...rangeOf(range.from, range.to), days: [] }
            : rangeOf('2026-09-08', '2027-06-22'),
        }),
      );
      renderPage('?vista=dia&fecha=2026-11-11');

      expect(await screen.findByText(texts.tables.noDays)).toBeInTheDocument();
    });
    describe('by meal type', () => {
      const MEAL_TYPES = [
        { mealType: { id: 'm1', name: 'Sin gluten', color: 'blue' as const }, attendees: 4 },
        { mealType: { id: 'm2', name: 'Vegetariana', color: 'green' as const }, attendees: 3 },
        { mealType: null, attendees: 18 },
      ];

      function dayWith(mealTypes: DiningReport['days'][number]['mealTypes'], days = true) {
        get.mockImplementation((_fetch, _id, range) => {
          if (!range) {
            return Promise.resolve({
              status: 'loaded',
              report: rangeOf('2026-09-08', '2027-06-22', { upToToday: true }),
            });
          }
          const report = rangeOf(range.from, range.to);
          return Promise.resolve({
            status: 'loaded',
            report: {
              ...report,
              days: days
                ? report.days.map((day) => (range.from === range.to ? { ...day, mealTypes } : day))
                : [],
            },
          });
        });
      }

      const section = () => screen.getByRole('region', { name: texts.mealTypes.title });

      it('lists each type with its name on its color and its figure, those without a type last', async () => {
        dayWith(MEAL_TYPES);
        renderPage('?vista=dia&fecha=2026-11-09');

        await screen.findByRole('heading', { name: texts.mealTypes.title });
        const rows = within(section()).getAllByRole('listitem');

        expect(rows.map((row) => row.textContent)).toEqual([
          'Sin gluten4',
          'Vegetariana3',
          `${texts.mealTypes.none}18`,
        ]);
        expect(within(rows[0] as HTMLElement).getByText('Sin gluten')).toHaveStyle({
          backgroundColor: '#cfe2ff',
        });
        expect(within(rows[1] as HTMLElement).getByText('Vegetariana')).toHaveStyle({
          backgroundColor: '#d1e7dd',
        });
        expect(
          within(rows[2] as HTMLElement).getByText(texts.mealTypes.none).className,
        ).not.toContain('cs-meal-type-chip');
      });

      it('goes between the totals and the classes of the day', async () => {
        dayWith(MEAL_TYPES);
        renderPage('?vista=dia&fecha=2026-11-09');

        const title = await screen.findByRole('heading', { name: texts.mealTypes.title });
        const totals = screen.getByTestId('dining-report-attendees');
        const classes = screen.getByRole('heading', { name: new RegExp(texts.day.title, 'u') });

        expect(
          totals.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
        expect(
          title.compareDocumentPosition(classes) & Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
      });

      it('says there are no attendees when there are no rows, also on a pending day', async () => {
        dayWith([]);
        renderPage('?vista=dia&fecha=2026-11-13');

        expect(await screen.findByText(texts.mealTypes.empty)).toBeInTheDocument();
        expect(within(section()).queryAllByRole('listitem')).toHaveLength(0);
      });

      it('is not shown when the day has no dining', async () => {
        dayWith(null, false);
        renderPage('?vista=dia&fecha=2026-11-14');

        expect(await screen.findByText(texts.tables.noDays)).toBeInTheDocument();
        expect(screen.queryByText(texts.mealTypes.title)).toBeNull();
        expect(screen.queryByText(texts.mealTypes.empty)).toBeNull();
      });

      it.each([
        ['month', '?vista=mes&mes=2026-11'],
        ['calendar', '?vista=calendario'],
      ])('is not shown in the %s tab', async (_name, search) => {
        renderPage(search);

        await screen.findByRole('button', { name: texts.export.button });
        expect(screen.queryByText(texts.mealTypes.title)).toBeNull();
      });

      it('is exported with the same rows', async () => {
        dayWith(MEAL_TYPES);
        renderPage('?vista=dia&fecha=2026-11-09');
        await screen.findByRole('heading', { name: texts.mealTypes.title });

        await userEvent.click(screen.getByRole('button', { name: texts.export.button }));

        const file = vi.mocked(downloadFile).mock.calls[0]?.[0];
        expect(file?.content).toContain(`<caption>${texts.mealTypes.title}</caption>`);
        expect(file?.content).toContain('Sin gluten');
        expect(file?.content).toContain('>18<');
      });

      it('is in English in English', async () => {
        await i18n.changeLanguage('en');
        dayWith(MEAL_TYPES);
        renderPage('?vista=dia&fecha=2026-11-09');

        expect(
          await screen.findByRole('heading', { name: 'Totals by meal type' }),
        ).toBeInTheDocument();
        expect(screen.getByText('No meal type')).toBeInTheDocument();
      });

      it('is titled «Totales por tipo de comida» and the old title is nowhere', async () => {
        dayWith(MEAL_TYPES);
        renderPage('?vista=dia&fecha=2026-11-09');

        expect(
          await screen.findByRole('heading', { name: 'Totales por tipo de comida' }),
        ).toBeInTheDocument();
        expect(screen.queryByText('Por tipo de comida')).toBeNull();
      });

      it('puts each figure right after its type, not spread to the other edge of the row', async () => {
        dayWith(MEAL_TYPES);
        renderPage('?vista=dia&fecha=2026-11-09');

        await screen.findByRole('heading', { name: texts.mealTypes.title });
        const rows = within(section()).getAllByRole('listitem');

        expect(rows).toHaveLength(3);
        for (const row of rows) {
          expect(row).not.toHaveClass('justify-content-between');
          expect(row).toHaveClass('d-flex', 'align-items-center', 'gap-2');
          // El tipo y la cifra son hermanos consecutivos de la misma fila.
          expect(row.children).toHaveLength(2);
          expect(row.children[1]).toHaveClass('fw-semibold');
        }
        expect(rows[0]?.children[0]).toHaveClass('cs-meal-type-chip');
        expect(rows[2]?.children[0]).toHaveTextContent(texts.mealTypes.none);
      });

      it('has no accessibility violations with the 12 colors, also at 360 px', async () => {
        media.setWidth(360);
        const colors = [
          'blue',
          'indigo',
          'purple',
          'pink',
          'red',
          'orange',
          'yellow',
          'green',
          'teal',
          'cyan',
          'brown',
          'gray',
        ] as const;
        dayWith([
          ...colors.map((color, index) => ({
            mealType: { id: `m${String(index)}`, name: `Tipo ${color}`, color },
            attendees: index + 1,
          })),
          { mealType: null, attendees: 5 },
        ]);
        const { container } = renderPage('?vista=dia&fecha=2026-11-09');
        await screen.findByRole('heading', { name: texts.mealTypes.title });

        expect(await wcagViolations(container)).toEqual([]);
      });
    });
  });

  describe('the month tab', () => {
    it('shows the month with its days, their status as text, the classes, the registered cost and the warnings', async () => {
      renderPage('?vista=mes&mes=2026-11');

      expect(
        await screen.findByRole('table', { name: texts.tables.daysTitle }),
      ).toBeInTheDocument();
      await waitFor(() => {
        expect(get).toHaveBeenLastCalledWith(expect.any(Function), ACTIVE_ID, {
          from: '2026-11-01',
          to: '2026-11-30',
        });
      });
      const days = screen.getByRole('table', { name: texts.tables.daysTitle });
      for (const status of ['COMPLETE', 'INCOMPLETE', 'NO_LIST', 'PENDING'] as const) {
        expect(within(days).getAllByText(texts.status[status]).length).toBeGreaterThan(0);
      }
      expect(screen.getByRole('table', { name: texts.tables.classesTitle })).toBeInTheDocument();
      expect(screen.getByTestId('dining-report-attendees')).toHaveTextContent('27');
      expect(screen.getByTestId('dining-report-cost')).toHaveTextContent('180,00');
      const notes = screen.getByTestId('dining-report-notes');
      expect(notes).toHaveTextContent('Cifras hasta hoy');
      expect(notes).toHaveTextContent('1 día de comedor pasado sin lista no suma');
      expect(notes).toHaveTextContent('1 día incompleto');
      expect(notes).toHaveTextContent('2 días pendientes');
    });

    it('lists the months of the period and clips the first one to the start of the period', async () => {
      const user = userEvent.setup();
      renderPage('?vista=mes');
      const select = await screen.findByLabelText(texts.monthLabel);

      expect(within(select).getAllByRole('option')).toHaveLength(10);
      expect(select).toHaveValue('2026-11');
      await user.selectOptions(select, '2026-09');

      await waitFor(() => {
        expect(get).toHaveBeenLastCalledWith(expect.any(Function), ACTIVE_ID, {
          from: '2026-09-08',
          to: '2026-09-30',
        });
      });
      expect(where()).toContain('mes=2026-09');
    });
  });

  describe('the calendar tab', () => {
    it('shows the whole period with the request it already made', async () => {
      renderPage('?vista=calendario');

      expect(
        await screen.findByRole('table', { name: texts.tables.daysTitle }),
      ).toBeInTheDocument();
      expect(get).toHaveBeenCalledTimes(1);
      expect(screen.getAllByText(/Del 8 sept.* 2026 al 22 jun.* 2027/u).length).toBeGreaterThan(0);
    });

    it('tells an archived calendar the same as an active one', async () => {
      get.mockResolvedValue({
        status: 'loaded',
        report: {
          ...reportOf(),
          calendar: { ...reportOf().calendar, archivedAt: '2027-07-01T08:00:00.000Z' },
        },
      });
      renderPage('?vista=calendario');

      expect(
        await screen.findByRole('table', { name: texts.tables.daysTitle }),
      ).toBeInTheDocument();
      expect(screen.getByTestId('dining-report-cost')).toHaveTextContent('180,00');
    });
  });

  describe('the tabs', () => {
    it('marks the open tab as the current one and changes the address when another is chosen', async () => {
      const user = userEvent.setup();
      renderPage();
      await screen.findByLabelText(texts.dayLabel);

      const nav = screen.getByRole('navigation', { name: texts.tabs.label });
      expect(within(nav).getByRole('link', { name: texts.tabs.day })).toHaveAttribute(
        'aria-current',
        'page',
      );
      await user.click(within(nav).getByRole('link', { name: texts.tabs.month }));

      expect(await screen.findByLabelText(texts.monthLabel)).toBeInTheDocument();
      expect(where()).toContain('vista=mes');
      expect(within(nav).getByRole('link', { name: texts.tabs.month })).toHaveAttribute(
        'aria-current',
        'page',
      );
    });

    it('asks for the calendar once and for each range once, even with StrictMode', async () => {
      renderPage('?vista=dia', true);
      await screen.findByLabelText(texts.dayLabel);
      await waitFor(() => {
        expect(get).toHaveBeenCalledTimes(2);
      });
    });
  });

  describe('failures', () => {
    it('offers to retry when the report cannot be loaded', async () => {
      const user = userEvent.setup();
      get.mockResolvedValueOnce({ status: 'unavailable' });
      renderPage();

      expect(await screen.findByRole('alert')).toHaveTextContent(texts.loadError);
      await user.click(screen.getByRole('button', { name: texts.retry }));

      expect(await screen.findByLabelText(texts.dayLabel)).toBeInTheDocument();
    });

    it('says the calendar does not exist', async () => {
      get.mockResolvedValue({ status: 'notFound' });
      renderPage();

      expect(await screen.findByRole('alert')).toHaveTextContent(texts.notFound);
    });

    it('says the range is not valid when the server rejects it', async () => {
      get.mockImplementation((_fetch, _id, range) =>
        Promise.resolve(
          range
            ? { status: 'validationError', details: [{ field: 'to', code: 'INVALID_RANGE' }] }
            : { status: 'loaded', report: reportOf() },
        ),
      );
      renderPage();

      expect(await screen.findByRole('alert')).toHaveTextContent(texts.invalidRange);
    });
  });

  describe('export', () => {
    it('downloads the HTML with the report that is open', async () => {
      const user = userEvent.setup();
      renderPage('?vista=mes&mes=2026-11');
      await screen.findByRole('table', { name: texts.tables.daysTitle });

      await user.click(screen.getByRole('button', { name: texts.export.button }));

      expect(downloadFile).toHaveBeenCalledTimes(1);
      const file = vi.mocked(downloadFile).mock.calls[0]?.[0];
      expect(file?.fileName).toBe('informe-comedor-2026-2027-2026-11-01_2026-11-30.html');
      expect(file?.mimeType).toBe('text/html;charset=utf-8');
      expect(file?.content).toContain('Informe del comedor · 2026-2027');
      expect(file?.content).toContain(`<caption>${texts.tables.classesTitle}</caption>`);
    });

    it('downloads the day with its classes of the day and without the «Classes» table', async () => {
      const user = userEvent.setup();
      renderPage('?vista=dia&fecha=2026-11-10');
      await screen.findByText(texts.status.INCOMPLETE);

      await user.click(screen.getByRole('button', { name: texts.export.button }));

      const file = vi.mocked(downloadFile).mock.calls[0]?.[0];
      expect(file?.fileName).toBe('informe-comedor-2026-2027-2026-11-10.html');
      expect(file?.content).toContain(`<caption>${texts.day.title}</caption>`);
      expect(file?.content).not.toContain(`<caption>${texts.tables.classesTitle}</caption>`);
    });

    it('downloads a day without dining with the same text as the screen and no tables', async () => {
      get.mockImplementation((_fetch, _id, range) =>
        Promise.resolve({
          status: 'loaded',
          report: range
            ? { ...rangeOf(range.from, range.to), days: [] }
            : rangeOf('2026-09-08', '2027-06-22'),
        }),
      );
      const user = userEvent.setup();
      renderPage('?vista=dia&fecha=2026-11-11');
      await screen.findByText(texts.tables.noDays);

      await user.click(screen.getByRole('button', { name: texts.export.button }));

      const file = vi.mocked(downloadFile).mock.calls[0]?.[0];
      expect(file?.content).toContain(texts.tables.noDays);
      expect(file?.content).not.toContain('<table');
    });
  });

  describe('at 360 px', () => {
    it('shows the days and the classes as cards, not tables', async () => {
      media.setWidth(360);
      renderPage('?vista=mes&mes=2026-11');

      expect(await screen.findByRole('list', { name: texts.tables.daysTitle })).toBeInTheDocument();
      expect(screen.queryByRole('table')).not.toBeInTheDocument();
      expect(screen.getByRole('list', { name: texts.tables.classesTitle })).toBeInTheDocument();
      expect(screen.getAllByRole('heading', { level: 3 }).length).toBeGreaterThan(0);
    });
  });

  describe('texts and accessibility', () => {
    it('shows the texts in English', async () => {
      await i18n.changeLanguage('en');
      renderPage('?vista=mes&mes=2026-11');

      expect(await screen.findByRole('button', { name: 'Export to HTML' })).toBeInTheDocument();
      expect(screen.getByTestId('dining-report-cost')).toHaveTextContent('€180.00');
    });

    it.each([
      ['day', '?vista=dia'],
      ['month', '?vista=mes&mes=2026-11'],
      ['calendar', '?vista=calendario'],
    ])('has no accessibility violations in the %s tab', async (_name, search) => {
      const { container } = renderPage(search);
      await screen.findByRole('button', { name: texts.export.button });
      await waitFor(() => {
        expect(screen.queryByText(texts.loading)).not.toBeInTheDocument();
      });

      expect(await wcagViolations(container)).toEqual([]);
    });

    it('has no accessibility violations at 360 px', async () => {
      media.setWidth(360);
      const { container } = renderPage('?vista=mes&mes=2026-11');
      await screen.findByRole('list', { name: texts.tables.daysTitle });

      expect(await wcagViolations(container)).toEqual([]);
    });
  });
});
