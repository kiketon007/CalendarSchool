import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import en from '../i18n/en.json';
import es from '../i18n/es.json';
import i18n from '../i18n/i18n';
import {
  diningDriveExportService,
  type DiningDriveExportOutcome,
} from '../services/diningDriveExportService';
import { sessionService } from '../services/sessionService';
import { SessionProvider } from '../session/SessionProvider';
import { ACTIVE_ID, sessionOf } from '../testSupport/dining';
import { wcagViolations } from '../testSupport/wcag';
import { DriveExportAction, type DriveConnectionState } from './DriveExportAction';

const texts = es.dining.report.drive;
const SHEET_URL = 'https://docs.google.com/spreadsheets/d/sheet-1/edit';

const exported: DiningDriveExportOutcome = {
  status: 'exported',
  export: { date: '2026-12-24', spreadsheetUrl: SHEET_URL, rowCount: 12, createdSpreadsheet: true },
};

/** El texto de una frase con un enlace dentro, tal como se lee. */
const sentence = (template: string) => template.replace(/<\/?settings>/gu, '');

describe('DriveExportAction', () => {
  let refresh: MockInstance<typeof sessionService.refresh>;
  let exportDay: MockInstance<typeof diningDriveExportService.exportDay>;
  const onInvalid = vi.fn();
  const onForbidden = vi.fn();

  beforeEach(() => {
    refresh = vi.spyOn(sessionService, 'refresh');
    refresh.mockResolvedValue({ status: 'authenticated', data: sessionOf('ADMIN') });
    exportDay = vi.spyOn(diningDriveExportService, 'exportDay');
    exportDay.mockResolvedValue(exported);
    onInvalid.mockReset();
    onForbidden.mockReset();
  });

  afterEach(async () => {
    refresh.mockRestore();
    exportDay.mockRestore();
    await i18n.changeLanguage('es');
  });

  function renderAction(
    props: { connection?: DriveConnectionState; hasDining?: boolean; day?: string } = {},
  ) {
    const { connection = 'ready', hasDining = true, day = '2026-12-24' } = props;
    return render(
      <MemoryRouter>
        <SessionProvider>
          <DriveExportAction
            calendarId={ACTIVE_ID}
            day={day}
            hasDining={hasDining}
            connection={connection}
            onInvalid={onInvalid}
            onForbidden={onForbidden}
          />
        </SessionProvider>
      </MemoryRouter>,
    );
  }

  describe('the button', () => {
    it('is enabled with the connection ready and a hint that the content is replaced', async () => {
      renderAction();

      const exportButton = await screen.findByRole('button', { name: texts.button });
      expect(exportButton).toBeEnabled();
      expect(exportButton).toHaveAccessibleDescription(texts.hint);
    });

    it('is disabled on a day without dining', async () => {
      renderAction({ hasDining: false });

      expect(await screen.findByRole('button', { name: texts.button })).toBeDisabled();
    });

    it('is disabled without a connection, with the text and a link to Settings', async () => {
      renderAction({ connection: 'needsConnection' });

      expect(await screen.findByRole('button', { name: texts.button })).toBeDisabled();
      const link = screen.getByRole('link', { name: 'Configuración' });
      expect(link).toHaveAttribute('href', '/configuracion');
      expect(link.parentElement).toHaveTextContent(sentence(texts.notConnected));
    });

    it('is disabled with an invalid connection, with its text and the link', async () => {
      renderAction({ connection: 'invalid' });

      expect(await screen.findByRole('button', { name: texts.button })).toBeDisabled();
      const link = screen.getByRole('link', { name: 'Configuración' });
      expect(link.parentElement).toHaveTextContent(sentence(texts.connectionInvalid));
    });

    it('does not say the connection is missing when it is ready', async () => {
      renderAction();

      await screen.findByRole('button', { name: texts.button });
      expect(screen.queryByRole('link', { name: 'Configuración' })).not.toBeInTheDocument();
    });
  });

  describe('exporting', () => {
    it('sends the day, says «Exportando…» with the button disabled, and then announces the result with the link', async () => {
      let finish: (outcome: DiningDriveExportOutcome) => void = () => undefined;
      exportDay.mockReturnValue(new Promise((resolve) => (finish = resolve)));
      const user = userEvent.setup();
      renderAction();

      await user.click(await screen.findByRole('button', { name: texts.button }));

      expect(exportDay).toHaveBeenCalledExactlyOnceWith(
        expect.any(Function),
        ACTIVE_ID,
        '2026-12-24',
      );
      const busy = screen.getByRole('button', { name: texts.exporting });
      expect(busy).toBeDisabled();

      finish(exported);

      const status = await screen.findByRole('status');
      expect(status).toHaveTextContent('Informe del 24/12/2026 exportado a Google Drive');
      const link = within(status).getByRole('link', { name: texts.openSheet });
      expect(link).toHaveAttribute('href', SHEET_URL);
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      expect(screen.getByRole('button', { name: texts.button })).toBeEnabled();
    });

    it('sends a single request when the button is pressed twice', async () => {
      exportDay.mockReturnValue(new Promise(() => undefined));
      const user = userEvent.setup();
      renderAction();
      const exportButton = await screen.findByRole('button', { name: texts.button });

      await user.dblClick(exportButton);

      expect(exportDay).toHaveBeenCalledTimes(1);
    });

    it('announces the date in the same numeric format in English', async () => {
      await i18n.changeLanguage('en');
      const user = userEvent.setup();
      renderAction();

      await user.click(await screen.findByRole('button', { name: en.dining.report.drive.button }));

      expect(await screen.findByRole('status')).toHaveTextContent(
        'Report for 24/12/2026 exported to Google Drive',
      );
      expect(screen.getByRole('link', { name: 'Open the sheet' })).toBeInTheDocument();
    });
  });

  describe('the errors', () => {
    it.each([
      ['notConnected', texts.notConnected],
      ['notConfigured', texts.notConnected],
      ['folderUnavailable', texts.folderUnavailable],
      ['connectionInvalid', texts.connectionInvalid],
    ] as const)('shows the text and the link to Settings for %s', async (status, template) => {
      exportDay.mockResolvedValue({ status });
      const user = userEvent.setup();
      renderAction();

      await user.click(await screen.findByRole('button', { name: texts.button }));

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(sentence(template));
      expect(within(alert).getByRole('link', { name: 'Configuración' })).toHaveAttribute(
        'href',
        '/configuracion',
      );
    });

    it('tells the page that the connection is invalid so the button stays disabled', async () => {
      exportDay.mockResolvedValue({ status: 'connectionInvalid' });
      const user = userEvent.setup();
      renderAction();

      await user.click(await screen.findByRole('button', { name: texts.button }));

      await waitFor(() => {
        expect(onInvalid).toHaveBeenCalledTimes(1);
      });
    });

    it.each(['failed', 'unauthenticated'] as const)(
      'shows the generic failure in an alert for %s and leaves the button enabled to retry',
      async (status) => {
        exportDay.mockResolvedValue({ status });
        const user = userEvent.setup();
        renderAction();

        await user.click(await screen.findByRole('button', { name: texts.button }));

        expect(await screen.findByRole('alert')).toHaveTextContent(texts.failed);
        expect(screen.getByRole('button', { name: texts.button })).toBeEnabled();
        expect(onInvalid).not.toHaveBeenCalled();
      },
    );

    it('treats a 403 like the rest of the report', async () => {
      exportDay.mockResolvedValue({ status: 'forbidden' });
      const user = userEvent.setup();
      renderAction();

      await user.click(await screen.findByRole('button', { name: texts.button }));

      await waitFor(() => {
        expect(onForbidden).toHaveBeenCalledTimes(1);
      });
    });

    it('removes the previous notice when the day changes', async () => {
      const user = userEvent.setup();
      const view = renderAction();
      await user.click(await screen.findByRole('button', { name: texts.button }));
      expect(await screen.findByRole('status')).toBeInTheDocument();

      view.rerender(
        <MemoryRouter>
          <SessionProvider>
            <DriveExportAction
              key="2026-12-23"
              calendarId={ACTIVE_ID}
              day="2026-12-23"
              hasDining
              connection="ready"
              onInvalid={onInvalid}
              onForbidden={onForbidden}
            />
          </SessionProvider>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.queryByRole('status')).not.toBeInTheDocument();
      });
    });

    it('still tells the page the connection is invalid when the day changed before the answer', async () => {
      let finish: (outcome: DiningDriveExportOutcome) => void = () => undefined;
      exportDay.mockReturnValue(new Promise((resolve) => (finish = resolve)));
      const user = userEvent.setup();
      const view = renderAction();
      await user.click(await screen.findByRole('button', { name: texts.button }));

      view.rerender(
        <MemoryRouter>
          <SessionProvider>
            <DriveExportAction
              key="2026-12-23"
              calendarId={ACTIVE_ID}
              day="2026-12-23"
              hasDining
              connection="ready"
              onInvalid={onInvalid}
              onForbidden={onForbidden}
            />
          </SessionProvider>
        </MemoryRouter>,
      );
      finish({ status: 'connectionInvalid' });

      await waitFor(() => {
        expect(onInvalid).toHaveBeenCalledTimes(1);
      });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });

  describe('accessibility', () => {
    it.each([
      ['ready', 'ready'],
      ['needing a connection', 'needsConnection'],
      ['invalid', 'invalid'],
    ] as const)('has no axe violations when %s', async (_name, connection) => {
      const { container } = renderAction({ connection });
      await screen.findByRole('button', { name: texts.button });

      expect(await wcagViolations(container)).toEqual([]);
    });

    it('has no axe violations with the result and with an error', async () => {
      const user = userEvent.setup();
      const { container } = renderAction();
      await user.click(await screen.findByRole('button', { name: texts.button }));
      await screen.findByRole('status');
      expect(await wcagViolations(container)).toEqual([]);

      exportDay.mockResolvedValue({ status: 'failed' });
      await user.click(screen.getByRole('button', { name: texts.button }));
      await screen.findByRole('alert');
      expect(await wcagViolations(container)).toEqual([]);
    });

    it('gives the button a minimum height class for touch screens', async () => {
      renderAction();

      expect(await screen.findByRole('button', { name: texts.button })).toHaveClass(
        'cs-dining-action',
      );
    });
  });
});
