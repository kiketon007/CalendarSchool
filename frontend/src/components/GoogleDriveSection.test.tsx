import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import es from '../i18n/es.json';
import '../i18n/i18n';
import {
  googleDriveService,
  type AuthorizeGoogleDriveOutcome,
  type DisconnectGoogleDriveOutcome,
  type GoogleDriveConnection,
  type GoogleDriveOutcome,
} from '../services/googleDriveService';
import { sessionService, type SessionData } from '../services/sessionService';
import { SessionProvider } from '../session/SessionProvider';
import { wcagViolations } from '../testSupport/wcag';
import { GoogleDriveSection } from './GoogleDriveSection';

const sessionData: SessionData = {
  session: { accessToken: 'signed.access.token', expiresIn: 900 },
  user: {
    id: '0192f5a0-0000-7000-8000-0000000000a1',
    email: 'jose.garcia@example.com',
    firstName: 'José María',
    lastName: 'García-López',
    role: 'ADMIN',
    defaultClassId: null,
  },
  school: { id: '0192f5a0-0000-7000-8000-000000000001', name: 'CEIP Lluís Vives' },
};

const disconnected: GoogleDriveConnection = {
  status: 'DISCONNECTED',
  accountEmail: null,
  folder: null,
  connectedAt: null,
};
const connected: GoogleDriveConnection = {
  status: 'CONNECTED',
  accountEmail: 'colegio@example.com',
  folder: { id: 'folder-1', name: 'Comedor' },
  connectedAt: '2026-12-25T10:00:00.000Z',
};
const withoutFolder: GoogleDriveConnection = { ...connected, folder: null };
const invalid: GoogleDriveConnection = { ...disconnected, status: 'INVALID' };
const notConfigured: GoogleDriveConnection = { ...disconnected, status: 'NOT_CONFIGURED' };

const loaded = (connection: GoogleDriveConnection): GoogleDriveOutcome => ({
  status: 'loaded',
  connection,
});

function renderSection({ strict = false, onForbidden = vi.fn() } = {}) {
  const tree = (
    <MemoryRouter>
      <SessionProvider>
        <GoogleDriveSection onForbidden={onForbidden} />
      </SessionProvider>
    </MemoryRouter>
  );
  const view = render(strict ? <StrictMode>{tree}</StrictMode> : tree);
  return { ...view, onForbidden };
}

describe('GoogleDriveSection', () => {
  let get: MockInstance<typeof googleDriveService.get>;
  let authorize: MockInstance<typeof googleDriveService.authorize>;
  let disconnect: MockInstance<typeof googleDriveService.disconnect>;
  let assign: ReturnType<typeof vi.fn>;
  const originalLocation = window.location;

  beforeEach(() => {
    vi.spyOn(sessionService, 'refresh').mockResolvedValue({
      status: 'authenticated',
      data: sessionData,
    });
    get = vi.spyOn(googleDriveService, 'get').mockResolvedValue(loaded(disconnected));
    authorize = vi.spyOn(googleDriveService, 'authorize').mockResolvedValue({
      status: 'started',
      authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth?state=s',
    });
    disconnect = vi
      .spyOn(googleDriveService, 'disconnect')
      .mockResolvedValue({ status: 'disconnected' });
    assign = vi.fn();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { ...originalLocation, assign },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
  });

  it('is a section named «Google Drive» with a level-2 heading', async () => {
    renderSection();

    expect(await screen.findByRole('heading', { level: 2, name: 'Google Drive' })).toBeVisible();
    expect(screen.getByRole('region', { name: 'Google Drive' })).toBeVisible();
  });

  it('asks for the connection once, also with StrictMode', async () => {
    renderSection({ strict: true });

    await screen.findByText(es.googleDrive.disconnected);

    expect(get).toHaveBeenCalledTimes(1);
  });

  it('shows a status while loading', () => {
    get.mockReturnValue(new Promise(() => undefined));
    renderSection();

    expect(screen.getByRole('status')).toHaveTextContent(es.googleDrive.loading);
  });

  it('shows an alert with «Reintentar» when the connection cannot be loaded, and asks again', async () => {
    get.mockResolvedValueOnce({ status: 'unavailable' });
    renderSection();

    expect(await screen.findByRole('alert')).toHaveTextContent(es.googleDrive.loadError);
    get.mockResolvedValue(loaded(disconnected));
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText(es.googleDrive.disconnected)).toBeVisible();
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('asks the page to leave when the server answers 403', async () => {
    get.mockResolvedValue({ status: 'forbidden' });
    const { onForbidden } = renderSection();

    await waitFor(() => {
      expect(onForbidden).toHaveBeenCalledTimes(1);
    });
  });

  describe('NOT_CONFIGURED', () => {
    it('says it is not available and offers no buttons', async () => {
      get.mockResolvedValue(loaded(notConfigured));
      renderSection();

      expect(await screen.findByText(es.googleDrive.notAvailable)).toBeVisible();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });
  });

  describe('DISCONNECTED', () => {
    it('says «No conectado» and offers «Conectar con Google» only', async () => {
      renderSection();

      expect(await screen.findByText(es.googleDrive.disconnected)).toBeVisible();
      expect(screen.getByRole('button', { name: 'Conectar con Google' })).toBeEnabled();
      expect(screen.queryByRole('button', { name: 'Desconectar' })).not.toBeInTheDocument();
    });

    it('asks for the authorization once and goes to the URL in the same tab', async () => {
      renderSection();

      await userEvent.click(await screen.findByRole('button', { name: 'Conectar con Google' }));

      await waitFor(() => {
        expect(assign).toHaveBeenCalledExactlyOnceWith(
          'https://accounts.google.com/o/oauth2/v2/auth?state=s',
        );
      });
      expect(authorize).toHaveBeenCalledTimes(1);
    });

    it('does not repeat the request on a double click', async () => {
      authorize.mockReturnValue(new Promise<AuthorizeGoogleDriveOutcome>(() => undefined));
      renderSection();
      const button = await screen.findByRole('button', { name: 'Conectar con Google' });

      await userEvent.dblClick(button);

      expect(authorize).toHaveBeenCalledTimes(1);
      expect(assign).not.toHaveBeenCalled();
    });

    it('shows the not-available text on a 409', async () => {
      authorize.mockResolvedValue({ status: 'notConfigured' });
      renderSection();

      await userEvent.click(await screen.findByRole('button', { name: 'Conectar con Google' }));

      expect(await screen.findByText(es.googleDrive.notAvailable)).toBeVisible();
      expect(screen.queryByRole('button')).not.toBeInTheDocument();
      expect(assign).not.toHaveBeenCalled();
    });

    it('shows an alert, and lets the person try again, when the authorization fails', async () => {
      authorize.mockResolvedValueOnce({ status: 'unavailable' });
      renderSection();

      await userEvent.click(await screen.findByRole('button', { name: 'Conectar con Google' }));

      expect(await screen.findByRole('alert')).toHaveTextContent(es.googleDrive.authorizeError);
      await userEvent.click(screen.getByRole('button', { name: 'Conectar con Google' }));
      await waitFor(() => {
        expect(assign).toHaveBeenCalledTimes(1);
      });
    });

    it('asks the page to leave when the authorization answers 403', async () => {
      authorize.mockResolvedValue({ status: 'forbidden' });
      const { onForbidden } = renderSection();

      await userEvent.click(await screen.findByRole('button', { name: 'Conectar con Google' }));

      await waitFor(() => {
        expect(onForbidden).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe('CONNECTED', () => {
    it('shows the account, the date and the folder as a link that opens in another tab', async () => {
      get.mockResolvedValue(loaded(connected));
      renderSection();

      expect(await screen.findByText('Conectado como colegio@example.com')).toBeVisible();
      expect(screen.getByText(/Desde el/)).toBeVisible();
      const link = screen.getByRole('link', { name: /Comedor/ });
      expect(link).toHaveAttribute('href', 'https://drive.google.com/drive/folders/folder-1');
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
      expect(screen.getByRole('button', { name: 'Cambiar carpeta' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Desconectar' })).toBeEnabled();
    });

    it('asks to choose a folder when there is none', async () => {
      get.mockResolvedValue(loaded(withoutFolder));
      renderSection();

      expect(await screen.findByText(es.googleDrive.noFolder)).toBeVisible();
      expect(screen.queryByRole('link')).not.toBeInTheDocument();
    });

    it('«Cambiar carpeta» starts the authorization like «Conectar»', async () => {
      get.mockResolvedValue(loaded(connected));
      renderSection();

      await userEvent.click(await screen.findByRole('button', { name: 'Cambiar carpeta' }));

      await waitFor(() => {
        expect(assign).toHaveBeenCalledTimes(1);
      });
      expect(authorize).toHaveBeenCalledTimes(1);
    });

    it('never shows the account email as the accessible name of a control', async () => {
      get.mockResolvedValue(loaded(connected));
      renderSection();
      await screen.findByText('Conectado como colegio@example.com');

      for (const button of screen.getAllByRole('button')) {
        expect(button).not.toHaveAccessibleName(/colegio@example\.com/);
      }
    });
  });

  describe('INVALID', () => {
    it('says the connection is no longer valid and offers to connect again or disconnect', async () => {
      get.mockResolvedValue(loaded(invalid));
      renderSection();

      expect(await screen.findByText(es.googleDrive.invalid)).toBeVisible();
      expect(screen.getByRole('button', { name: 'Conectar con Google' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Desconectar' })).toBeEnabled();
    });
  });

  describe('disconnecting', () => {
    beforeEach(() => {
      get.mockResolvedValue(loaded(connected));
    });

    async function openDialog() {
      renderSection();
      await userEvent.click(await screen.findByRole('button', { name: 'Desconectar' }));
      return screen.findByRole('dialog', { name: es.googleDrive.confirmDisconnect.title });
    }

    it('asks for confirmation first, with the focus on «Cancelar», and sends nothing', async () => {
      const dialog = await openDialog();

      await waitFor(() => {
        expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toHaveFocus();
      });
      expect(disconnect).not.toHaveBeenCalled();
    });

    it('cancelling closes the dialog and keeps the connection', async () => {
      const dialog = await openDialog();

      await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
      expect(disconnect).not.toHaveBeenCalled();
      expect(screen.getByText('Conectado como colegio@example.com')).toBeVisible();
    });

    it('confirming sends the DELETE once and leaves the section «No conectado»', async () => {
      const dialog = await openDialog();

      await userEvent.click(within(dialog).getByRole('button', { name: 'Desconectar' }));

      expect(await screen.findByText(es.googleDrive.disconnected)).toBeVisible();
      expect(disconnect).toHaveBeenCalledTimes(1);
      expect(screen.queryByText(/Conectado como/)).not.toBeInTheDocument();
      expect(get).toHaveBeenCalledTimes(1);
    });

    it('does not repeat the DELETE on a double click', async () => {
      disconnect.mockReturnValue(new Promise<DisconnectGoogleDriveOutcome>(() => undefined));
      const dialog = await openDialog();

      await userEvent.dblClick(within(dialog).getByRole('button', { name: 'Desconectar' }));

      expect(disconnect).toHaveBeenCalledTimes(1);
    });

    it('shows an alert and keeps the connection when the DELETE fails', async () => {
      disconnect.mockResolvedValue({ status: 'unavailable' });
      const dialog = await openDialog();

      await userEvent.click(within(dialog).getByRole('button', { name: 'Desconectar' }));

      expect(await screen.findByText(es.googleDrive.disconnectError)).toBeVisible();
      expect(screen.getByText('Conectado como colegio@example.com')).toBeVisible();
    });
  });

  describe('accessibility', () => {
    it.each([
      ['not available', notConfigured],
      ['disconnected', disconnected],
      ['connected with a folder', connected],
      ['connected without a folder', withoutFolder],
      ['invalid', invalid],
    ])('has no WCAG violations when %s', async (_name, connection) => {
      get.mockResolvedValue(loaded(connection));
      const { container } = renderSection();
      await screen.findByRole('heading', { level: 2, name: 'Google Drive' });
      await waitFor(() => {
        expect(screen.queryByText(es.googleDrive.loading)).not.toBeInTheDocument();
      });

      expect(await wcagViolations(container)).toEqual([]);
    });

    it('has no WCAG violations with the confirmation dialog open', async () => {
      get.mockResolvedValue(loaded(connected));
      renderSection();
      await userEvent.click(await screen.findByRole('button', { name: 'Desconectar' }));
      await screen.findByRole('dialog');

      expect(await wcagViolations(document.body)).toEqual([]);
    });

    it('keeps its buttons at least 44 px tall through the form-action class', async () => {
      get.mockResolvedValue(loaded(connected));
      renderSection();

      for (const button of await screen.findAllByRole('button')) {
        expect(button).toHaveClass('cs-form-action');
      }
    });
  });
});
