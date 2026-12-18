import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import es from '../i18n/es.json';
import '../i18n/i18n';
import { coursesService } from '../services/coursesService';
import { invitationsService } from '../services/invitationsService';
import { sessionService, type SessionData } from '../services/sessionService';
import { usersService, type SchoolUser } from '../services/usersService';
import { SessionProvider } from '../session/SessionProvider';
import { courses } from '../testSupport/dining';
import { UsersPage } from './UsersPage';

const ACTOR_ID = '0192f5a0-0000-7000-8000-0000000000a1';
const URL = 'http://localhost:5173/restablecer#secret-token';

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

function userWith(overrides: Partial<SchoolUser> & Pick<SchoolUser, 'id' | 'email'>): SchoolUser {
  return {
    firstName: 'Nombre',
    lastName: 'Apellido',
    role: 'MEMBER',
    status: 'ACTIVE',
    passwordResetPending: false,
    defaultClass: null,
    createdAt: '2026-10-08T09:30:00.000Z',
    ...overrides,
  };
}

const actor = userWith({
  id: ACTOR_ID,
  firstName: 'José María',
  lastName: 'García-López',
  email: 'jose.garcia@example.com',
  role: 'ADMIN',
});
const member = userWith({
  id: '0192f5a0-0000-7000-8000-0000000000a2',
  firstName: 'Luis',
  lastName: 'López',
  email: 'luis.lopez@example.com',
});
const pendingMember = userWith({
  id: '0192f5a0-0000-7000-8000-0000000000a3',
  firstName: 'Eva',
  lastName: 'Ruiz',
  email: 'eva.ruiz@example.com',
  passwordResetPending: true,
});
const suspended = userWith({
  id: '0192f5a0-0000-7000-8000-0000000000a4',
  firstName: 'Ana',
  lastName: 'Pérez',
  email: 'ana.perez@example.com',
  status: 'SUSPENDED',
});
const users = [actor, member, pendingMember, suspended];

const texts = es.users;
const resetTexts = es.users.passwordReset;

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

/** La fila de la tabla del usuario con ese email. */
async function rowOf(user: SchoolUser): Promise<HTMLElement> {
  const cell = await screen.findByText(user.email);
  return cell.closest('tr')!;
}

const created = (user: SchoolUser) =>
  ({
    status: 'created',
    passwordReset: {
      userId: user.id,
      createdAt: '2026-10-17T10:00:00.000Z',
      expiresAt: '2026-10-20T10:00:00.000Z',
    },
    url: URL,
  }) as const;

const editName = (user: SchoolUser) => `Editar a ${user.firstName} ${user.lastName}`;

/** Abre el modal «Editar» del usuario. */
async function openEditor(user: SchoolUser): Promise<HTMLElement> {
  await userEvent.click(within(await rowOf(user)).getByRole('button', { name: editName(user) }));
  return screen.findByRole('dialog', { name: editName(user) });
}

/** Reglas automáticas de WCAG 2.1 nivel AA. El contraste lo mide el navegador, no jsdom. */
async function wcagViolations(container: HTMLElement): Promise<string[]> {
  const results = await axe.run(container, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return results.violations.map(
    ({ id, nodes }) => `${id}: ${nodes.map((node) => node.target.join(' ')).join(', ')}`,
  );
}

describe('UsersPage password reset', () => {
  let list: MockInstance<typeof usersService.list>;
  let generate: MockInstance<typeof usersService.generatePasswordReset>;
  let revoke: MockInstance<typeof usersService.revokePasswordReset>;

  beforeEach(() => {
    vi.spyOn(sessionService, 'refresh').mockResolvedValue({
      status: 'authenticated',
      data: sessionData,
    });
    list = vi.spyOn(usersService, 'list').mockResolvedValue({ status: 'loaded', users });
    vi.spyOn(invitationsService, 'list').mockResolvedValue({ status: 'loaded', invitations: [] });
    vi.spyOn(coursesService, 'list').mockResolvedValue({ status: 'loaded', courses });
    generate = vi.spyOn(usersService, 'generatePasswordReset');
    revoke = vi.spyOn(usersService, 'revokePasswordReset');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('which rows and modals offer it', () => {
    it('no longer offers the reset or revoke buttons in any row', async () => {
      renderPage();

      for (const user of [member, actor, pendingMember, suspended]) {
        const row = within(await rowOf(user));
        expect(row.queryByRole('button', { name: resetTexts.action })).not.toBeInTheDocument();
        expect(row.queryByRole('button', { name: resetTexts.revoke })).not.toBeInTheDocument();
      }
    });

    it('offers to reset the password in the modal of an active user, also the own one', async () => {
      renderPage();

      for (const user of [member, actor]) {
        const dialog = await openEditor(user);
        expect(within(dialog).getByRole('button', { name: resetTexts.action })).toBeEnabled();
        await userEvent.click(within(dialog).getByRole('button', { name: es.users.edit.cancel }));
        await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      }
    });

    it('does not offer edit for a suspended user', async () => {
      renderPage();

      const row = within(await rowOf(suspended));

      expect(row.queryByRole('button', { name: editName(suspended) })).not.toBeInTheDocument();
    });

    it('marks the row with a pending reset and offers to revoke it or to generate a new one in the modal', async () => {
      renderPage();

      expect(within(await rowOf(pendingMember)).getByText(resetTexts.pending)).toBeInTheDocument();
      expect(within(await rowOf(member)).queryByText(resetTexts.pending)).not.toBeInTheDocument();
      const dialog = await openEditor(pendingMember);
      expect(within(dialog).getByRole('button', { name: resetTexts.revoke })).toBeEnabled();
      expect(within(dialog).getByRole('button', { name: resetTexts.action })).toBeEnabled();
    });

    it('does not offer to revoke without a pending reset', async () => {
      renderPage();

      const dialog = await openEditor(member);

      expect(
        within(dialog).queryByRole('button', { name: resetTexts.revoke }),
      ).not.toBeInTheDocument();
    });
  });

  describe('generating the link', () => {
    it('shows the link inside the modal, marks the row and does not reload the list', async () => {
      generate.mockResolvedValue(created(member));
      renderPage();
      const dialog = await openEditor(member);

      await userEvent.click(within(dialog).getByRole('button', { name: resetTexts.action }));

      expect(await within(dialog).findByLabelText(resetTexts.link.label)).toHaveValue(URL);
      expect(within(dialog).getByText(resetTexts.link.warning)).toBeInTheDocument();
      expect(
        within(dialog).getByRole('group', {
          name: resetTexts.link.title.replace('{{name}}', 'Luis López'),
        }),
      ).toBeInTheDocument();
      expect(generate).toHaveBeenCalledExactlyOnceWith(expect.any(Function), member.id);
      expect(within(await rowOf(member)).getByText(resetTexts.pending)).toBeInTheDocument();
      expect(list).toHaveBeenCalledOnce();
      // El panel no se pinta sobre la tabla.
      expect(
        within(screen.getByTestId('users-page')).queryByLabelText(resetTexts.link.label),
      ).not.toBeInTheDocument();
    });

    it('discards the link with Done and never keeps it in the storage', async () => {
      generate.mockResolvedValue(created(member));
      renderPage();
      const dialog = await openEditor(member);
      await userEvent.click(within(dialog).getByRole('button', { name: resetTexts.action }));
      await screen.findByLabelText(resetTexts.link.label);

      await userEvent.click(screen.getByRole('button', { name: es.invitations.link.done }));

      expect(screen.queryByLabelText(resetTexts.link.label)).not.toBeInTheDocument();
      expect(screen.getByRole('dialog')).toBeVisible();
      expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('secret-token');
    });

    it('does not keep the link when the modal is opened again', async () => {
      generate.mockResolvedValue(created(member));
      renderPage();
      const dialog = await openEditor(member);
      await userEvent.click(within(dialog).getByRole('button', { name: resetTexts.action }));
      await screen.findByLabelText(resetTexts.link.label);
      await userEvent.click(screen.getByRole('button', { name: es.invitations.link.done }));
      await userEvent.click(within(dialog).getByRole('button', { name: es.users.edit.cancel }));
      await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

      await openEditor(member);

      expect(screen.queryByLabelText(resetTexts.link.label)).not.toBeInTheDocument();
    });

    it('shows the not active notice inside the modal for a 409', async () => {
      generate.mockResolvedValue({ status: 'userNotActive' });
      renderPage();
      const dialog = await openEditor(member);

      await userEvent.click(within(dialog).getByRole('button', { name: resetTexts.action }));

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        texts.errors.passwordResetUserNotActive,
      );
      expect(screen.queryByLabelText(resetTexts.link.label)).not.toBeInTheDocument();
    });

    it('closes the modal, warns and reloads the list for a 404, without emptying it', async () => {
      generate.mockResolvedValue({ status: 'notFound' });
      renderPage();
      const dialog = await openEditor(member);

      await userEvent.click(within(dialog).getByRole('button', { name: resetTexts.action }));

      expect(await screen.findByRole('alert')).toHaveTextContent(texts.errors.notFound);
      expect(list).toHaveBeenCalledTimes(2);
      expect(await rowOf(member)).toBeInTheDocument();
      await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('leaves for onboarding on a 403', async () => {
      generate.mockResolvedValue({ status: 'forbidden' });
      renderPage();
      const dialog = await openEditor(member);

      await userEvent.click(within(dialog).getByRole('button', { name: resetTexts.action }));

      expect(await screen.findByTestId('onboarding-page')).toBeInTheDocument();
    });

    it('shows a generic notice inside the modal when the link cannot be generated', async () => {
      generate.mockResolvedValue({ status: 'unavailable' });
      renderPage();
      const dialog = await openEditor(member);

      await userEvent.click(within(dialog).getByRole('button', { name: resetTexts.action }));

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        texts.errors.passwordResetUnavailable,
      );
    });
  });

  describe('revoking the link', () => {
    it('unmarks the row and stops offering to revoke', async () => {
      revoke.mockResolvedValue({ status: 'revoked' });
      renderPage();
      const dialog = await openEditor(pendingMember);

      await userEvent.click(within(dialog).getByRole('button', { name: resetTexts.revoke }));

      const row = within(await rowOf(pendingMember));
      expect(revoke).toHaveBeenCalledExactlyOnceWith(expect.any(Function), pendingMember.id);
      await vi.waitFor(() => expect(row.queryByText(resetTexts.pending)).not.toBeInTheDocument());
      await vi.waitFor(() =>
        expect(
          within(dialog).queryByRole('button', { name: resetTexts.revoke }),
        ).not.toBeInTheDocument(),
      );
      expect(list).toHaveBeenCalledOnce();
    });

    it('warns and reloads the list for a 404', async () => {
      revoke.mockResolvedValue({ status: 'notFound' });
      renderPage();
      const dialog = await openEditor(pendingMember);

      await userEvent.click(within(dialog).getByRole('button', { name: resetTexts.revoke }));

      expect(await screen.findByRole('alert')).toHaveTextContent(texts.errors.notFound);
      expect(list).toHaveBeenCalledTimes(2);
    });

    it('leaves for onboarding on a 403', async () => {
      revoke.mockResolvedValue({ status: 'forbidden' });
      renderPage();
      const dialog = await openEditor(pendingMember);

      await userEvent.click(within(dialog).getByRole('button', { name: resetTexts.revoke }));

      expect(await screen.findByTestId('onboarding-page')).toBeInTheDocument();
    });

    it('shows a generic notice inside the modal and keeps the mark when it cannot be revoked', async () => {
      revoke.mockResolvedValue({ status: 'unavailable' });
      renderPage();
      const dialog = await openEditor(pendingMember);

      await userEvent.click(within(dialog).getByRole('button', { name: resetTexts.revoke }));

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        texts.errors.passwordResetRevokeUnavailable,
      );
      expect(within(await rowOf(pendingMember)).getByText(resetTexts.pending)).toBeInTheDocument();
    });
  });

  it('has no WCAG A or AA violations with a pending row and the link inside the modal', async () => {
    generate.mockResolvedValue(created(member));
    renderPage();
    const dialog = await openEditor(member);
    await userEvent.click(within(dialog).getByRole('button', { name: resetTexts.action }));
    await screen.findByLabelText(resetTexts.link.label);

    expect(await wcagViolations(document.body)).toEqual([]);
  });
});
