import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import es from '../i18n/es.json';
import i18n from '../i18n/i18n';
import { coursesService } from '../services/coursesService';
import { sessionService } from '../services/sessionService';
import { usersService, type SchoolUser } from '../services/usersService';
import { SessionProvider } from '../session/SessionProvider';
import { CLASS_A_ID, CLASS_B_ID, courses, sessionOf } from '../testSupport/dining';
import { wcagViolations } from '../testSupport/wcag';
import { EditUserModal } from './EditUserModal';

const texts = es.users.edit;

const USER_ID = '0192f5a0-0000-7000-8000-0000000000a2';
const LINK = 'https://example.test/restablecer#token';

const member: SchoolUser = {
  id: USER_ID,
  firstName: 'Marta',
  lastName: 'García',
  email: 'marta@example.com',
  role: 'MEMBER',
  status: 'ACTIVE',
  passwordResetPending: false,
  defaultClass: { id: CLASS_A_ID, name: 'A', courseName: '1º Primaria' },
  createdAt: '2026-10-07T09:30:00.000Z',
};
const withClassB: SchoolUser = {
  ...member,
  defaultClass: { id: CLASS_B_ID, name: 'B', courseName: '1º Primaria' },
};
const asAdmin: SchoolUser = { ...member, role: 'ADMIN' };
const adminWithClassB: SchoolUser = { ...asAdmin, defaultClass: withClassB.defaultClass };

describe('EditUserModal', () => {
  let refresh: MockInstance<typeof sessionService.refresh>;
  let list: MockInstance<typeof coursesService.list>;
  let setDefaultClass: MockInstance<typeof usersService.setDefaultClass>;
  let changeRole: MockInstance<typeof usersService.changeRole>;
  let generate: MockInstance<typeof usersService.generatePasswordReset>;
  let revoke: MockInstance<typeof usersService.revokePasswordReset>;
  const onClose = vi.fn();
  const onUserUpdated = vi.fn();
  const onGone = vi.fn();
  const onForbidden = vi.fn();

  beforeEach(() => {
    onClose.mockReset();
    onUserUpdated.mockReset();
    onGone.mockReset();
    onForbidden.mockReset();
    refresh = vi.spyOn(sessionService, 'refresh');
    refresh.mockResolvedValue({ status: 'authenticated', data: sessionOf('ADMIN') });
    list = vi.spyOn(coursesService, 'list');
    list.mockResolvedValue({ status: 'loaded', courses });
    setDefaultClass = vi.spyOn(usersService, 'setDefaultClass');
    setDefaultClass.mockResolvedValue({ status: 'updated', user: withClassB });
    changeRole = vi.spyOn(usersService, 'changeRole');
    changeRole.mockResolvedValue({ status: 'updated', user: asAdmin });
    generate = vi.spyOn(usersService, 'generatePasswordReset');
    generate.mockResolvedValue({
      status: 'created',
      passwordReset: {} as never,
      url: LINK,
    });
    revoke = vi.spyOn(usersService, 'revokePasswordReset');
    revoke.mockResolvedValue({ status: 'revoked' });
  });

  afterEach(async () => {
    refresh.mockRestore();
    list.mockRestore();
    setDefaultClass.mockRestore();
    changeRole.mockRestore();
    generate.mockRestore();
    revoke.mockRestore();
    await i18n.changeLanguage('es');
  });

  /** Hace de página: guarda el usuario de la fila y lo sustituye con cada `onUserUpdated`. */
  function Harness({ initial, show }: { initial: SchoolUser | null; show: boolean }) {
    const [user, setUser] = useState(initial);
    return (
      <SessionProvider>
        <EditUserModal
          show={show}
          user={user}
          onClose={onClose}
          onUserUpdated={(updated) => {
            onUserUpdated(updated);
            setUser(updated);
          }}
          onGone={onGone}
          onForbidden={onForbidden}
        />
      </SessionProvider>
    );
  }

  function renderModal(initial: SchoolUser | null = member, show = true) {
    return render(<Harness initial={initial} show={show} />);
  }

  const select = () => screen.findByRole('combobox', { name: es.users.defaultClass.label });
  const saveButton = () => screen.getByRole('button', { name: texts.save });
  const cancelButton = () => screen.getByRole('button', { name: texts.cancel });
  const closeButton = () => screen.getByRole('button', { name: texts.close });
  const resetButton = () => screen.getByRole('button', { name: es.users.passwordReset.action });

  describe('presentation', () => {
    it('is named after the user and asks for the classes once when it opens, with a loading status', async () => {
      renderModal();

      expect(await screen.findByRole('status')).toHaveTextContent(es.users.defaultClass.loading);
      expect(await screen.findByRole('dialog', { name: 'Editar a Marta García' })).toBeVisible();
      await select();
      expect(list).toHaveBeenCalledTimes(1);
    });

    it('has a «Rol» fieldset with two radios and the current role chosen', async () => {
      renderModal();
      await select();

      const group = screen.getByRole('group', { name: texts.roleLegend });
      expect(within(group).getByRole('radio', { name: texts.roleMember })).toBeChecked();
      expect(within(group).getByRole('radio', { name: texts.roleAdmin })).not.toBeChecked();
    });

    it('offers «Sin clase por defecto» and the classes grouped by course, with the current one chosen', async () => {
      renderModal();

      const dropdown = await select();
      expect(dropdown).toHaveValue(CLASS_A_ID);
      expect(
        within(dropdown).getByRole('option', { name: es.users.defaultClass.none }),
      ).toHaveValue('');
      const group = screen.getByRole('group', { name: '1º Primaria' });
      expect(within(group).getByRole('option', { name: 'B' })).toBeInTheDocument();
      expect(screen.queryByRole('group', { name: '2º Primaria' })).not.toBeInTheDocument();
    });

    it('has «Sin clase por defecto» chosen when the user has none', async () => {
      renderModal({ ...member, defaultClass: null });

      expect(await select()).toHaveValue('');
    });

    it('shows the help text under the class select and links it with aria-describedby', async () => {
      renderModal();

      const dropdown = await select();
      const help = screen.getByText(texts.classHelp);
      expect(help).toBeVisible();
      expect(dropdown).toHaveAccessibleDescription(texts.classHelp);
    });

    it('shows an error with «Reintentar» when the classes cannot be loaded, with the select disabled', async () => {
      const user = userEvent.setup();
      list.mockResolvedValueOnce({ status: 'unavailable' });
      renderModal();

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(es.users.defaultClass.loadError);
      expect(screen.getByRole('combobox', { name: es.users.defaultClass.label })).toBeDisabled();

      await user.click(within(alert).getByRole('button', { name: es.users.retry }));

      expect(await select()).toBeEnabled();
      expect(list).toHaveBeenCalledTimes(2);
    });

    it('keeps «Guardar» disabled without changes and after undoing one', async () => {
      const user = userEvent.setup();
      renderModal();
      await user.selectOptions(await select(), CLASS_B_ID);
      expect(saveButton()).toBeEnabled();

      await user.selectOptions(await select(), CLASS_A_ID);

      expect(saveButton()).toBeDisabled();
      await user.click(screen.getByRole('radio', { name: texts.roleAdmin }));
      expect(saveButton()).toBeEnabled();
      await user.click(screen.getByRole('radio', { name: texts.roleMember }));
      expect(saveButton()).toBeDisabled();
    });

    it('asks for nothing while it is closed', () => {
      renderModal(member, false);

      expect(list).not.toHaveBeenCalled();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('shows the texts in English', async () => {
      await i18n.changeLanguage('en');
      renderModal();

      expect(await screen.findByRole('combobox', { name: 'Default class' })).toBeVisible();
      expect(screen.getByRole('radio', { name: 'Administrator' })).toBeVisible();
      expect(screen.getByRole('button', { name: 'Save' })).toBeVisible();
    });

    it('has no accessibility violations', async () => {
      renderModal();
      await select();

      expect(await wcagViolations(document.body)).toEqual([]);
    });
  });

  describe('saving', () => {
    it('sends only the class when only the class changes, delivers the user and closes', async () => {
      const user = userEvent.setup();
      renderModal();
      await user.selectOptions(await select(), CLASS_B_ID);

      await user.click(saveButton());

      await waitFor(() => {
        expect(onClose).toHaveBeenCalledTimes(1);
      });
      expect(setDefaultClass).toHaveBeenCalledTimes(1);
      expect(setDefaultClass.mock.calls[0]?.[1]).toBe(USER_ID);
      expect(setDefaultClass.mock.calls[0]?.[2]).toBe(CLASS_B_ID);
      expect(changeRole).not.toHaveBeenCalled();
      expect(onUserUpdated).toHaveBeenCalledWith(withClassB);
    });

    it('sends null when «Sin clase por defecto» is chosen', async () => {
      const user = userEvent.setup();
      renderModal();
      await user.selectOptions(await select(), '');

      await user.click(saveButton());

      await waitFor(() => {
        expect(onClose).toHaveBeenCalled();
      });
      expect(setDefaultClass.mock.calls[0]?.[2]).toBeNull();
    });

    it('sends only the role when only the role changes', async () => {
      const user = userEvent.setup();
      renderModal();
      await select();
      await user.click(screen.getByRole('radio', { name: texts.roleAdmin }));

      await user.click(saveButton());

      await waitFor(() => {
        expect(onClose).toHaveBeenCalledTimes(1);
      });
      expect(changeRole).toHaveBeenCalledTimes(1);
      expect(changeRole.mock.calls[0]?.[1]).toBe(USER_ID);
      expect(changeRole.mock.calls[0]?.[2]).toBe('ADMIN');
      expect(setDefaultClass).not.toHaveBeenCalled();
      expect(onUserUpdated).toHaveBeenCalledWith(asAdmin);
    });

    it('sends the role only after the class has answered 200', async () => {
      const user = userEvent.setup();
      let finishClass: () => void = () => undefined;
      setDefaultClass.mockReturnValue(
        new Promise((resolve) => {
          finishClass = () => {
            resolve({ status: 'updated', user: withClassB });
          };
        }),
      );
      renderModal();
      await user.selectOptions(await select(), CLASS_B_ID);
      await user.click(screen.getByRole('radio', { name: texts.roleAdmin }));

      await user.click(saveButton());

      expect(setDefaultClass).toHaveBeenCalledTimes(1);
      expect(changeRole).not.toHaveBeenCalled();
      finishClass();
      await waitFor(() => {
        expect(changeRole).toHaveBeenCalledTimes(1);
      });
      await waitFor(() => {
        expect(onClose).toHaveBeenCalledTimes(1);
      });
      expect(onUserUpdated).toHaveBeenCalledTimes(2);
    });

    it('disables everything while it saves, cannot be closed and sends a single request on a double click', async () => {
      const user = userEvent.setup();
      let finish: () => void = () => undefined;
      setDefaultClass.mockReturnValue(
        new Promise((resolve) => {
          finish = () => {
            resolve({ status: 'updated', user: withClassB });
          };
        }),
      );
      renderModal();
      await user.selectOptions(await select(), CLASS_B_ID);

      await user.dblClick(saveButton());

      expect(saveButton()).toBeDisabled();
      expect(cancelButton()).toBeDisabled();
      expect(closeButton()).toBeDisabled();
      expect(setDefaultClass).toHaveBeenCalledTimes(1);
      await user.keyboard('{Escape}');
      expect(onClose).not.toHaveBeenCalled();
      finish();
      await waitFor(() => {
        expect(onClose).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe('errors', () => {
    it('keeps the modal open after a partial save and says what was saved and why the role was not', async () => {
      const user = userEvent.setup();
      setDefaultClass.mockResolvedValue({ status: 'updated', user: adminWithClassB });
      changeRole.mockResolvedValue({ status: 'lastAdminRequired' });
      renderModal(asAdmin);
      await user.selectOptions(await select(), CLASS_B_ID);
      await user.click(screen.getByRole('radio', { name: texts.roleMember }));

      await user.click(saveButton());

      expect(await screen.findByRole('alert')).toHaveTextContent(es.users.errors.lastAdminRequired);
      expect(screen.getByRole('status')).toHaveTextContent(texts.classSaved);
      expect(screen.getByRole('radio', { name: texts.roleMember })).toBeChecked();
      expect(onClose).not.toHaveBeenCalled();
      expect(onUserUpdated).toHaveBeenCalledTimes(1);
    });

    it('sends only the role on a new «Guardar» after a partial save', async () => {
      const user = userEvent.setup();
      setDefaultClass.mockResolvedValue({ status: 'updated', user: adminWithClassB });
      changeRole.mockResolvedValueOnce({ status: 'lastAdminRequired' });
      renderModal(asAdmin);
      await user.selectOptions(await select(), CLASS_B_ID);
      await user.click(screen.getByRole('radio', { name: texts.roleMember }));
      await user.click(saveButton());
      await screen.findByRole('alert');
      changeRole.mockResolvedValueOnce({ status: 'updated', user: member });

      await user.click(saveButton());

      await waitFor(() => {
        expect(onClose).toHaveBeenCalledTimes(1);
      });
      expect(setDefaultClass).toHaveBeenCalledTimes(1);
      expect(changeRole).toHaveBeenCalledTimes(2);
    });

    it('warns that the class no longer exists, reloads the classes and does not send the role', async () => {
      const user = userEvent.setup();
      setDefaultClass.mockResolvedValue({ status: 'classNotFound' });
      renderModal();
      await user.selectOptions(await select(), CLASS_B_ID);
      await user.click(screen.getByRole('radio', { name: texts.roleAdmin }));

      await user.click(saveButton());

      expect(await screen.findByRole('alert')).toHaveTextContent(es.users.defaultClass.gone);
      await waitFor(() => {
        expect(list).toHaveBeenCalledTimes(2);
      });
      expect(changeRole).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
      expect(screen.getByRole('radio', { name: texts.roleAdmin })).toBeChecked();
    });

    it.each([
      ['setDefaultClass', es.users.errors.defaultClassUnavailable],
      ['changeRole', es.users.errors.unavailable],
    ] as const)(
      'shows a generic notice in the modal when %s is unavailable',
      async (which, text) => {
        const user = userEvent.setup();
        if (which === 'setDefaultClass') {
          setDefaultClass.mockResolvedValue({ status: 'unavailable' });
        } else {
          changeRole.mockResolvedValue({ status: 'unavailable' });
        }
        renderModal();
        await user.selectOptions(await select(), CLASS_B_ID);
        await user.click(screen.getByRole('radio', { name: texts.roleAdmin }));

        await user.click(saveButton());

        expect(await screen.findByRole('alert')).toHaveTextContent(text);
        expect(onClose).not.toHaveBeenCalled();
      },
    );

    it.each([
      ['notFound', () => onGone],
      ['forbidden', () => onForbidden],
    ] as const)('delivers %s to the page', async (status, handler) => {
      const user = userEvent.setup();
      changeRole.mockResolvedValue({ status });
      renderModal();
      await select();
      await user.click(screen.getByRole('radio', { name: texts.roleAdmin }));

      await user.click(saveButton());

      await waitFor(() => {
        expect(handler()).toHaveBeenCalledTimes(1);
      });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('closes without sending anything with «Cancelar», the «×» and Escape', async () => {
      const user = userEvent.setup();
      renderModal();
      await user.selectOptions(await select(), CLASS_B_ID);

      await user.click(cancelButton());
      await user.click(closeButton());
      await user.keyboard('{Escape}');

      expect(onClose).toHaveBeenCalledTimes(3);
      expect(setDefaultClass).not.toHaveBeenCalled();
      expect(changeRole).not.toHaveBeenCalled();
    });
  });

  describe('password reset', () => {
    async function openLink() {
      const user = userEvent.setup();
      renderModal();
      await select();
      await user.click(resetButton());
      await screen.findByRole('textbox', { name: es.users.passwordReset.link.label });
      return user;
    }

    it('sends at once, keeps the draft and shows the link panel inside the modal', async () => {
      const user = userEvent.setup();
      renderModal();
      await user.selectOptions(await select(), CLASS_B_ID);

      await user.click(resetButton());

      const dialog = await screen.findByRole('dialog');
      expect(
        await within(dialog).findByRole('textbox', { name: es.users.passwordReset.link.label }),
      ).toHaveValue(LINK);
      expect(generate).toHaveBeenCalledTimes(1);
      expect(onUserUpdated).toHaveBeenCalledWith({ ...member, passwordResetPending: true });
      expect(screen.getByRole('combobox', { name: es.users.defaultClass.label })).toHaveValue(
        CLASS_B_ID,
      );
      expect(setDefaultClass).not.toHaveBeenCalled();
    });

    it('cannot be closed while the link is shown', async () => {
      const user = await openLink();

      await user.keyboard('{Escape}');
      await user.click(document.querySelector('.modal') as HTMLElement);

      expect(onClose).not.toHaveBeenCalled();
      expect(closeButton()).toBeDisabled();
      expect(cancelButton()).toBeDisabled();
      expect(saveButton()).toBeDisabled();
    });

    it('«Hecho» discards the link, keeps the modal open and allows closing again', async () => {
      const user = userEvent.setup();
      renderModal();
      await user.selectOptions(await select(), CLASS_B_ID);
      await user.click(resetButton());
      await screen.findByRole('textbox', { name: es.users.passwordReset.link.label });

      await user.click(screen.getByRole('button', { name: es.invitations.link.done }));

      expect(
        screen.queryByRole('textbox', { name: es.users.passwordReset.link.label }),
      ).not.toBeInTheDocument();
      expect(screen.getByRole('dialog')).toBeVisible();
      expect(screen.getByRole('combobox', { name: es.users.defaultClass.label })).toHaveValue(
        CLASS_B_ID,
      );
      expect(cancelButton()).toBeEnabled();
      expect(saveButton()).toBeEnabled();
    });

    it('offers «Revocar restablecimiento» only when a reset is pending and sends at once', async () => {
      const user = userEvent.setup();
      renderModal({ ...member, passwordResetPending: true });
      await select();

      await user.click(screen.getByRole('button', { name: es.users.passwordReset.revoke }));

      await waitFor(() => {
        expect(onUserUpdated).toHaveBeenCalledWith({ ...member, passwordResetPending: false });
      });
      expect(revoke).toHaveBeenCalledTimes(1);
      await waitFor(() => {
        expect(
          screen.queryByRole('button', { name: es.users.passwordReset.revoke }),
        ).not.toBeInTheDocument();
      });
    });

    it('does not offer «Revocar restablecimiento» without a pending reset', async () => {
      renderModal();
      await select();

      expect(
        screen.queryByRole('button', { name: es.users.passwordReset.revoke }),
      ).not.toBeInTheDocument();
    });

    it('revoking discards the link when it was shown', async () => {
      const user = await openLink();

      await user.click(screen.getByRole('button', { name: es.invitations.link.done }));
      await user.click(resetButton());
      await screen.findByRole('textbox', { name: es.users.passwordReset.link.label });
      // El enlace a la vista bloquea el cierre, pero no la revocación.
      await user.click(screen.getByRole('button', { name: es.users.passwordReset.revoke }));

      await waitFor(() => {
        expect(
          screen.queryByRole('textbox', { name: es.users.passwordReset.link.label }),
        ).not.toBeInTheDocument();
      });
    });

    it.each([
      [{ status: 'userNotActive' }, es.users.errors.passwordResetUserNotActive],
      [{ status: 'unavailable' }, es.users.errors.passwordResetUnavailable],
    ] as const)('shows %j inside the modal', async (outcome, text) => {
      const user = userEvent.setup();
      generate.mockResolvedValue(outcome);
      renderModal();
      await select();

      await user.click(resetButton());

      expect(await screen.findByRole('alert')).toHaveTextContent(text);
    });

    it('shows the revoke failure inside the modal', async () => {
      const user = userEvent.setup();
      revoke.mockResolvedValue({ status: 'unavailable' });
      renderModal({ ...member, passwordResetPending: true });
      await select();

      await user.click(screen.getByRole('button', { name: es.users.passwordReset.revoke }));

      expect(await screen.findByRole('alert')).toHaveTextContent(
        es.users.errors.passwordResetRevokeUnavailable,
      );
    });

    it('delivers notFound and forbidden to the page', async () => {
      const user = userEvent.setup();
      generate.mockResolvedValueOnce({ status: 'notFound' });
      renderModal();
      await select();
      await user.click(resetButton());
      await waitFor(() => {
        expect(onGone).toHaveBeenCalledTimes(1);
      });

      generate.mockResolvedValueOnce({ status: 'forbidden' });
      await user.click(resetButton());
      await waitFor(() => {
        expect(onForbidden).toHaveBeenCalledTimes(1);
      });
    });

    it('sends a single request on a double click', async () => {
      const user = userEvent.setup();
      generate.mockReturnValue(new Promise(() => undefined));
      renderModal();
      await select();

      await user.dblClick(resetButton());

      expect(generate).toHaveBeenCalledTimes(1);
    });
  });
});
