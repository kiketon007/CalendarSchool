import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import es from '../i18n/es.json';
import '../i18n/i18n';
import { mealTypesService } from '../services/mealTypesService';
import { sessionService, type SessionData } from '../services/sessionService';
import { SessionProvider } from '../session/SessionProvider';
import { wcagViolations } from '../testSupport/wcag';
import { SettingsPage } from './SettingsPage';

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

function Where() {
  return <span data-testid="path">{useLocation().pathname}</span>;
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/configuracion']}>
      <SessionProvider>
        <Routes>
          <Route path="/configuracion" element={<SettingsPage />} />
          <Route path="/onboarding" element={<Where />} />
        </Routes>
      </SessionProvider>
    </MemoryRouter>,
  );
}

describe('SettingsPage', () => {
  let refresh: MockInstance<typeof sessionService.refresh>;
  let list: MockInstance<typeof mealTypesService.list>;

  beforeEach(() => {
    refresh = vi
      .spyOn(sessionService, 'refresh')
      .mockResolvedValue({ status: 'authenticated', data: sessionData });
    list = vi.spyOn(mealTypesService, 'list').mockResolvedValue({
      status: 'loaded',
      mealTypes: [
        {
          id: '0192f5a0-0000-7000-8000-0000000000f1',
          name: 'Halal',
          color: 'blue',
          isDefault: false,
          createdAt: '2026-12-19T09:30:00.000Z',
        },
      ],
    });
  });

  afterEach(() => {
    refresh.mockRestore();
    list.mockRestore();
  });

  it('shows the header with the eyebrow, the title and the description', async () => {
    renderPage();

    const page = await screen.findByTestId('settings-page');

    expect(within(page).getByText(es.settings.eyebrow)).toBeInTheDocument();
    expect(
      within(page).getByRole('heading', { level: 1, name: es.settings.title }),
    ).toBeInTheDocument();
    expect(within(page).getByText(es.settings.description)).toBeInTheDocument();
  });

  it('is a main region with the meal types section as its first section', async () => {
    renderPage();

    const page = await screen.findByTestId('settings-page');

    expect(page.tagName).toBe('MAIN');
    expect(
      within(page).getByRole('heading', { level: 2, name: es.mealTypes.title }),
    ).toBeInTheDocument();
    expect(await within(page).findByText('Halal')).toBeInTheDocument();
  });

  it('orders the headings h1 then h2', async () => {
    renderPage();

    await screen.findByText('Halal');

    expect(screen.getAllByRole('heading').map((heading) => heading.tagName)).toEqual(['H1', 'H2']);
  });

  it('renews the session and goes to /onboarding when the server answers 403', async () => {
    list.mockResolvedValue({ status: 'forbidden' });

    renderPage();

    expect(await screen.findByTestId('path')).toHaveTextContent('/onboarding');
    await waitFor(() => {
      expect(refresh).toHaveBeenCalledTimes(2);
    });
    expect(screen.queryByTestId('settings-page')).not.toBeInTheDocument();
  });

  it('has no accessibility violations', async () => {
    const { container } = renderPage();
    await screen.findByText('Halal');

    expect(await wcagViolations(container)).toEqual([]);
  });
});
