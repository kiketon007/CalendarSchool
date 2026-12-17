import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import es from '../i18n/es.json';
import '../i18n/i18n';
import { coursesService } from '../services/coursesService';
import { invitationsService } from '../services/invitationsService';
import { sessionService, type SessionData } from '../services/sessionService';
import { usersService, type SchoolUser } from '../services/usersService';
import { SessionProvider } from '../session/SessionProvider';
import { CLASS_A_ID, CLASS_B_ID, courses } from '../testSupport/dining';
import { UsersPage } from './UsersPage';

const ACTOR_ID = '0192f5a0-0000-7000-8000-0000000000a1';

const sessionData: SessionData = {
  session: { accessToken: 'signed.access.token', expiresIn: 900 },
  user: {
    id: ACTOR_ID,
    email: 'jose.garcia@example.com',
    firstName: 'José María',
    lastName: 'García-López',
    role: 'ADMIN',
    defaultClassId: null,
  },
  school: { id: '0192f5a0-0000-7000-8000-000000000001', name: 'CEIP Lluís Vives' },
};

function userOf(overrides: Partial<SchoolUser>): SchoolUser {
  return {
    id: '0192f5a0-0000-7000-8000-0000000000a2',
    firstName: 'Luis',
    lastName: 'López',
    email: 'luis.lopez@example.com',
    role: 'MEMBER',
    status: 'ACTIVE',
    passwordResetPending: false,
    defaultClass: null,
    createdAt: '2026-10-08T09:30:00.000Z',
    ...overrides,
  };
}

const actor = userOf({
  id: ACTOR_ID,
  firstName: 'José María',
  lastName: 'García-López',
  email: 'jose.garcia@example.com',
  role: 'ADMIN',
});
const marta = userOf({
  id: '0192f5a0-0000-7000-8000-0000000000a5',
  firstName: 'Marta',
  lastName: 'Núñez',
  email: 'marta.nunez@example.com',
  defaultClass: { id: CLASS_A_ID, name: 'A', courseName: '1º Primaria' },
});
const luis = userOf({});
const suspended = userOf({
  id: '0192f5a0-0000-7000-8000-0000000000a4',
  firstName: 'Ana',
  lastName: 'Pérez',
  email: 'ana.perez@example.com',
  status: 'SUSPENDED',
});
const users = [actor, luis, marta, suspended];

const texts = es.users;

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/usuarios']}>
      <SessionProvider>
        <Routes>
          <Route path="/usuarios" element={<UsersPage />} />
          <Route path="/onboarding" element={<div data-testid="onboarding-page" />} />
        </Routes>
      </SessionProvider>
    </MemoryRouter>,
  );
}

async function rowOf(user: SchoolUser): Promise<HTMLElement> {
  const cell = await screen.findByText(user.email);
  return cell.closest('tr')!;
}

const openButtonOf = (row: HTMLElement) =>
  within(row).queryByRole('button', { name: /^Clase por defecto de / });

describe('UsersPage default class', () => {
  let refresh: MockInstance<typeof sessionService.refresh>;
  let list: MockInstance<typeof usersService.list>;
  let setDefaultClass: MockInstance<typeof usersService.setDefaultClass>;

  beforeEach(() => {
    refresh = vi
      .spyOn(sessionService, 'refresh')
      .mockResolvedValue({ status: 'authenticated', data: sessionData });
    list = vi.spyOn(usersService, 'list').mockResolvedValue({ status: 'loaded', users });
    vi.spyOn(invitationsService, 'list').mockResolvedValue({ status: 'loaded', invitations: [] });
    vi.spyOn(coursesService, 'list').mockResolvedValue({ status: 'loaded', courses });
    setDefaultClass = vi.spyOn(usersService, 'setDefaultClass');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the «Clase por defecto» column as «curso · clase» or «Sin clase por defecto»', async () => {
    renderPage();

    expect(
      await screen.findByRole('columnheader', { name: texts.columns.defaultClass }),
    ).toBeVisible();
    expect(await within(await rowOf(marta)).findByText('1º Primaria · A')).toBeVisible();
    expect(within(await rowOf(luis)).getByText(texts.defaultClass.none)).toBeVisible();
  });

  it('offers the button only in the rows of active users, also in the own one', async () => {
    renderPage();

    expect(openButtonOf(await rowOf(actor))).toBeInTheDocument();
    expect(openButtonOf(await rowOf(marta))).toBeInTheDocument();
    expect(openButtonOf(await rowOf(suspended))).not.toBeInTheDocument();
    expect(openButtonOf(await rowOf(marta))).toHaveAccessibleName(
      'Clase por defecto de Marta Núñez',
    );
    expect(openButtonOf(await rowOf(marta))).toHaveTextContent(texts.defaultClass.action);
  });

  it('opens the dialog of the user, with the current class chosen, and sends nothing on cancel', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(openButtonOf(await rowOf(marta))!);

    const dialog = await screen.findByRole('dialog', { name: 'Clase por defecto de Marta Núñez' });
    expect(
      await within(dialog).findByRole('combobox', { name: texts.defaultClass.label }),
    ).toHaveValue(CLASS_A_ID);
    await user.click(within(dialog).getByRole('button', { name: texts.defaultClass.cancel }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(setDefaultClass).not.toHaveBeenCalled();
  });

  it('replaces the row with the saved user, without reloading the list, and closes the dialog', async () => {
    const user = userEvent.setup();
    setDefaultClass.mockResolvedValue({
      status: 'updated',
      user: { ...luis, defaultClass: { id: CLASS_B_ID, name: 'B', courseName: '1º Primaria' } },
    });
    renderPage();
    await user.click(openButtonOf(await rowOf(luis))!);
    const dialog = await screen.findByRole('dialog');
    await user.selectOptions(
      await within(dialog).findByRole('combobox', { name: texts.defaultClass.label }),
      CLASS_B_ID,
    );

    await user.click(within(dialog).getByRole('button', { name: texts.defaultClass.save }));

    expect(await within(await rowOf(luis)).findByText('1º Primaria · B')).toBeVisible();
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(list).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('renews the session when the administrator changes the class of their own row', async () => {
    const user = userEvent.setup();
    setDefaultClass.mockResolvedValue({
      status: 'updated',
      user: { ...actor, defaultClass: { id: CLASS_A_ID, name: 'A', courseName: '1º Primaria' } },
    });
    renderPage();
    await user.click(openButtonOf(await rowOf(actor))!);
    const dialog = await screen.findByRole('dialog');
    await user.selectOptions(
      await within(dialog).findByRole('combobox', { name: texts.defaultClass.label }),
      CLASS_A_ID,
    );
    expect(refresh).toHaveBeenCalledTimes(1);

    await user.click(within(dialog).getByRole('button', { name: texts.defaultClass.save }));

    await waitFor(() => {
      expect(refresh).toHaveBeenCalledTimes(2);
    });
  });

  it('warns that the user is no longer available and reloads the list on a 404', async () => {
    const user = userEvent.setup();
    setDefaultClass.mockResolvedValue({ status: 'notFound' });
    renderPage();
    await user.click(openButtonOf(await rowOf(luis))!);
    const dialog = await screen.findByRole('dialog');
    await user.selectOptions(
      await within(dialog).findByRole('combobox', { name: texts.defaultClass.label }),
      CLASS_B_ID,
    );

    await user.click(within(dialog).getByRole('button', { name: texts.defaultClass.save }));

    expect(await screen.findByRole('alert')).toHaveTextContent(texts.errors.notFound);
    await waitFor(() => {
      expect(list).toHaveBeenCalledTimes(2);
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows a generic warning when saving fails', async () => {
    const user = userEvent.setup();
    setDefaultClass.mockResolvedValue({ status: 'unavailable' });
    renderPage();
    await user.click(openButtonOf(await rowOf(luis))!);
    const dialog = await screen.findByRole('dialog');
    await user.selectOptions(
      await within(dialog).findByRole('combobox', { name: texts.defaultClass.label }),
      CLASS_B_ID,
    );

    await user.click(within(dialog).getByRole('button', { name: texts.defaultClass.save }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      texts.errors.defaultClassUnavailable,
    );
    expect(within(await rowOf(luis)).getByText(texts.defaultClass.none)).toBeVisible();
  });

  it('renews the session and leaves for onboarding on a 403', async () => {
    const user = userEvent.setup();
    setDefaultClass.mockResolvedValue({ status: 'forbidden' });
    renderPage();
    await user.click(openButtonOf(await rowOf(luis))!);
    const dialog = await screen.findByRole('dialog');
    await user.selectOptions(
      await within(dialog).findByRole('combobox', { name: texts.defaultClass.label }),
      CLASS_B_ID,
    );

    await user.click(within(dialog).getByRole('button', { name: texts.defaultClass.save }));

    expect(await screen.findByTestId('onboarding-page')).toBeInTheDocument();
  });
});
