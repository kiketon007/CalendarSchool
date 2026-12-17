import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import es from '../i18n/es.json';
import i18n from '../i18n/i18n';
import { coursesService } from '../services/coursesService';
import { sessionService } from '../services/sessionService';
import { usersService, type SchoolUser } from '../services/usersService';
import { SessionProvider } from '../session/SessionProvider';
import { CLASS_A_ID, CLASS_B_ID, courses, sessionOf } from '../testSupport/dining';
import { wcagViolations } from '../testSupport/wcag';
import { DefaultClassModal } from './DefaultClassModal';

const texts = es.users.defaultClass;

const USER_ID = '0192f5a0-0000-7000-8000-0000000000a2';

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
const updated: SchoolUser = {
  ...member,
  defaultClass: { id: CLASS_B_ID, name: 'B', courseName: '1º Primaria' },
};

describe('DefaultClassModal', () => {
  let refresh: MockInstance<typeof sessionService.refresh>;
  let list: MockInstance<typeof coursesService.list>;
  let setDefaultClass: MockInstance<typeof usersService.setDefaultClass>;
  const onCancel = vi.fn();
  const onUpdated = vi.fn();
  const onFailed = vi.fn();

  beforeEach(() => {
    onCancel.mockReset();
    onUpdated.mockReset();
    onFailed.mockReset();
    refresh = vi.spyOn(sessionService, 'refresh');
    refresh.mockResolvedValue({ status: 'authenticated', data: sessionOf('ADMIN') });
    list = vi.spyOn(coursesService, 'list');
    list.mockResolvedValue({ status: 'loaded', courses });
    setDefaultClass = vi.spyOn(usersService, 'setDefaultClass');
    setDefaultClass.mockResolvedValue({ status: 'updated', user: updated });
  });

  afterEach(async () => {
    refresh.mockRestore();
    list.mockRestore();
    setDefaultClass.mockRestore();
    await i18n.changeLanguage('es');
  });

  function renderModal(show = true, user: SchoolUser | null = member) {
    return render(
      <SessionProvider>
        <DefaultClassModal
          show={show}
          user={user}
          onCancel={onCancel}
          onUpdated={onUpdated}
          onFailed={onFailed}
        />
      </SessionProvider>,
    );
  }

  const select = () => screen.findByRole('combobox', { name: texts.label });
  const saveButton = () => screen.getByRole('button', { name: texts.save });

  it('is named after the user and asks for the classes once when it opens, with a loading status', async () => {
    renderModal();

    expect(await screen.findByRole('status')).toHaveTextContent(texts.loading);
    expect(
      await screen.findByRole('dialog', { name: 'Clase por defecto de Marta García' }),
    ).toBeVisible();
    await select();
    expect(list).toHaveBeenCalledTimes(1);
  });

  it('offers «Sin clase por defecto» and the classes grouped by course, with the current one chosen', async () => {
    renderModal();

    const dropdown = await select();
    expect(dropdown).toHaveValue(CLASS_A_ID);
    expect(within(dropdown).getByRole('option', { name: texts.none })).toHaveValue('');
    const group = screen.getByRole('group', { name: '1º Primaria' });
    expect(within(group).getByRole('option', { name: 'A' })).toBeInTheDocument();
    expect(within(group).getByRole('option', { name: 'B' })).toBeInTheDocument();
    // Un curso sin clases no ofrece un grupo vacío.
    expect(screen.queryByRole('group', { name: '2º Primaria' })).not.toBeInTheDocument();
  });

  it('has «Sin clase por defecto» chosen when the user has none', async () => {
    renderModal(true, { ...member, defaultClass: null });

    expect(await select()).toHaveValue('');
  });

  it('shows an error with «Reintentar» when the classes cannot be loaded, and asks again', async () => {
    const user = userEvent.setup();
    list.mockResolvedValueOnce({ status: 'unavailable' });
    renderModal();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(texts.loadError);
    expect(screen.queryByRole('button', { name: texts.save })).toBeDisabled();

    await user.click(within(alert).getByRole('button', { name: es.users.retry }));

    expect(await select()).toBeVisible();
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('says so when the school has no classes', async () => {
    list.mockResolvedValue({
      status: 'loaded',
      courses: [{ ...courses[0], classes: [] } as never],
    });
    renderModal();

    expect(await screen.findByText(texts.noClasses)).toBeVisible();
  });

  it('sends nothing when it is cancelled', async () => {
    const user = userEvent.setup();
    renderModal();
    await select();

    await user.click(screen.getByRole('button', { name: texts.cancel }));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(setDefaultClass).not.toHaveBeenCalled();
  });

  it('saves the chosen class and delivers the updated user', async () => {
    const user = userEvent.setup();
    renderModal();
    await user.selectOptions(await select(), CLASS_B_ID);

    await user.click(saveButton());

    await waitFor(() => {
      expect(onUpdated).toHaveBeenCalledWith(updated);
    });
    expect(setDefaultClass).toHaveBeenCalledTimes(1);
    expect(setDefaultClass.mock.calls[0]?.[1]).toBe(USER_ID);
    expect(setDefaultClass.mock.calls[0]?.[2]).toBe(CLASS_B_ID);
  });

  it('sends null when «Sin clase por defecto» is chosen', async () => {
    const user = userEvent.setup();
    renderModal();
    await user.selectOptions(await select(), '');

    await user.click(saveButton());

    await waitFor(() => {
      expect(onUpdated).toHaveBeenCalled();
    });
    expect(setDefaultClass.mock.calls[0]?.[2]).toBeNull();
  });

  it('disables the buttons while it saves and sends a single request on a double click', async () => {
    const user = userEvent.setup();
    let finish: (user: SchoolUser) => void = () => undefined;
    setDefaultClass.mockReturnValue(
      new Promise((resolve) => {
        finish = (value) => {
          resolve({ status: 'updated', user: value });
        };
      }),
    );
    renderModal();
    await user.selectOptions(await select(), CLASS_B_ID);

    await user.dblClick(saveButton());

    expect(saveButton()).toBeDisabled();
    expect(screen.getByRole('button', { name: texts.cancel })).toBeDisabled();
    expect(setDefaultClass).toHaveBeenCalledTimes(1);
    finish(updated);
    await waitFor(() => {
      expect(onUpdated).toHaveBeenCalledTimes(1);
    });
  });

  it('warns that the class no longer exists, reloads the classes and does not deliver anything', async () => {
    const user = userEvent.setup();
    setDefaultClass.mockResolvedValue({ status: 'classNotFound' });
    renderModal();
    await user.selectOptions(await select(), CLASS_B_ID);

    await user.click(saveButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(texts.gone);
    await waitFor(() => {
      expect(list).toHaveBeenCalledTimes(2);
    });
    expect(onUpdated).not.toHaveBeenCalled();
    expect(onFailed).not.toHaveBeenCalled();
    // Sigue abierto y se puede volver a guardar.
    await waitFor(() => {
      expect(saveButton()).toBeEnabled();
    });
  });

  it.each(['notFound', 'forbidden', 'unauthenticated', 'unavailable'] as const)(
    'delivers the outcome %s to the page',
    async (status) => {
      const user = userEvent.setup();
      setDefaultClass.mockResolvedValue({ status });
      renderModal();
      await user.selectOptions(await select(), CLASS_B_ID);

      await user.click(saveButton());

      await waitFor(() => {
        expect(onFailed).toHaveBeenCalledWith(status);
      });
      expect(onUpdated).not.toHaveBeenCalled();
    },
  );

  it('asks for nothing while it is closed', () => {
    renderModal(false);

    expect(list).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the texts in English', async () => {
    await i18n.changeLanguage('en');
    renderModal();

    expect(await screen.findByRole('combobox', { name: 'Default class' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Save' })).toBeVisible();
  });

  it('has no accessibility violations', async () => {
    renderModal();
    await select();

    expect(await wcagViolations(document.body)).toEqual([]);
  });
});
