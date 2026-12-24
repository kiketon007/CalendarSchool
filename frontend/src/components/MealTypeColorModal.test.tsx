import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import es from '../i18n/es.json';
import '../i18n/i18n';
import {
  mealTypesService,
  type ChangeMealTypeColorOutcome,
  type MealType,
  type MealTypeColor,
} from '../services/mealTypesService';
import { sessionService, type SessionData } from '../services/sessionService';
import { SessionProvider } from '../session/SessionProvider';
import { wcagViolations } from '../testSupport/wcag';
import { MealTypeColorModal } from './MealTypeColorModal';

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

function mealType(n: number, name: string, color: MealTypeColor): MealType {
  return {
    id: `0192f5a0-0000-7000-8000-0000000000f${String(n)}`,
    name,
    color,
    isDefault: false,
    createdAt: '2026-12-19T09:30:00.000Z',
  };
}

const vegetarian = mealType(1, 'Vegetariana', 'green');
const glutenFree = mealType(2, 'Sin gluten', 'orange');
const school = [vegetarian, glutenFree];

const pending = <T,>() => new Promise<T>(() => undefined);

function renderModal(props: Partial<Parameters<typeof MealTypeColorModal>[0]> = {}) {
  const handlers = {
    onClose: vi.fn(),
    onChanged: vi.fn(),
    onStale: vi.fn(),
    onForbidden: vi.fn(),
  };
  const all = { show: true, mealType: vegetarian, mealTypes: school, ...handlers, ...props };
  const view = render(
    <MemoryRouter>
      <SessionProvider>
        <MealTypeColorModal {...all} />
      </SessionProvider>
    </MemoryRouter>,
  );
  return {
    ...handlers,
    rerender: (next: Partial<typeof all>) => {
      view.rerender(
        <MemoryRouter>
          <SessionProvider>
            <MealTypeColorModal {...all} {...next} />
          </SessionProvider>
        </MemoryRouter>,
      );
    },
  };
}

const dialog = () => screen.findByRole('dialog');
const save = () => screen.getByRole('button', { name: es.mealTypes.color.save });
const cancel = () => screen.getByRole('button', { name: es.mealTypes.color.cancel });
const choose = (name: string) => userEvent.click(screen.getByRole('radio', { name }));

describe('MealTypeColorModal', () => {
  let refresh: MockInstance<typeof sessionService.refresh>;
  let changeColor: MockInstance<typeof mealTypesService.changeColor>;

  beforeEach(() => {
    refresh = vi
      .spyOn(sessionService, 'refresh')
      .mockResolvedValue({ status: 'authenticated', data: sessionData });
    changeColor = vi.spyOn(mealTypesService, 'changeColor');
  });

  afterEach(() => {
    refresh.mockRestore();
    changeColor.mockRestore();
  });

  it('opens a dialog titled with the type, with its color selected and focused', async () => {
    renderModal();

    const modal = await dialog();

    expect(
      within(modal).getByRole('heading', { name: 'Color de Vegetariana' }),
    ).toBeInTheDocument();
    expect(modal).toHaveAccessibleName('Color de Vegetariana');
    expect(within(modal).getByRole('radio', { name: 'Verde' })).toBeChecked();
    await waitFor(() => {
      expect(within(modal).getByRole('radio', { name: 'Verde' })).toHaveFocus();
    });
  });

  it('shows no dialog when it is closed', () => {
    renderModal({ show: false });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('disables the colors used by other types of the school', async () => {
    renderModal();
    await dialog();

    expect(screen.getByRole('radio', { name: /Naranja/u })).toBeDisabled();
    expect(screen.getByRole('radio', { name: /Naranja/u })).toHaveAccessibleDescription(
      'En uso: Sin gluten',
    );
  });

  describe('saving', () => {
    it('sends the chosen color, closes through onChanged with the type the server returned', async () => {
      const changed = { ...vegetarian, color: 'pink' } as const;
      changeColor.mockResolvedValue({ status: 'changed', mealType: changed });
      const { onChanged, onClose } = renderModal();
      await dialog();

      await choose('Rosa');
      await userEvent.click(save());

      await waitFor(() => {
        expect(onChanged).toHaveBeenCalledExactlyOnceWith(changed);
      });
      expect(changeColor).toHaveBeenCalledExactlyOnceWith(
        expect.any(Function),
        vegetarian.id,
        'pink',
      );
      expect(onClose).not.toHaveBeenCalled();
    });

    it('closes without sending anything when the color has not changed', async () => {
      const { onClose, onChanged } = renderModal();
      await dialog();

      await userEvent.click(save());

      expect(onClose).toHaveBeenCalledOnce();
      expect(changeColor).not.toHaveBeenCalled();
      expect(onChanged).not.toHaveBeenCalled();
    });

    it('sends a single request on a double click and disables the button while it saves', async () => {
      changeColor.mockReturnValue(pending<ChangeMealTypeColorOutcome>());
      renderModal();
      await dialog();
      await choose('Rosa');

      await userEvent.dblClick(save());

      expect(changeColor).toHaveBeenCalledOnce();
      expect(screen.getByRole('button', { name: es.mealTypes.color.saving })).toBeDisabled();
    });

    it('cannot be closed while it saves', async () => {
      changeColor.mockReturnValue(pending<ChangeMealTypeColorOutcome>());
      const { onClose } = renderModal();
      await dialog();
      await choose('Rosa');
      await userEvent.click(save());

      await userEvent.keyboard('{Escape}');

      expect(cancel()).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Cerrar' })).toBeDisabled();
      expect(onClose).not.toHaveBeenCalled();
      for (const radio of screen.getAllByRole('radio')) {
        expect(radio).toBeDisabled();
      }
    });
  });

  describe('closing without saving', () => {
    it.each([
      ['«Cancelar»', () => userEvent.click(cancel())],
      ['the close button', () => userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))],
      ['Escape', () => userEvent.keyboard('{Escape}')],
    ])('closes with %s without sending anything', async (_label, close) => {
      const { onClose, onChanged } = renderModal();
      await dialog();
      await choose('Rosa');

      await close();

      expect(onClose).toHaveBeenCalledOnce();
      expect(changeColor).not.toHaveBeenCalled();
      expect(onChanged).not.toHaveBeenCalled();
    });
  });

  describe('when the server does not accept it', () => {
    it('says the color is in use, asks for the list again and goes back to the color of the type', async () => {
      changeColor.mockResolvedValue({ status: 'colorInUse' });
      const { onStale, onChanged, onClose } = renderModal();
      await dialog();
      await choose('Rosa');

      await userEvent.click(save());

      expect(await screen.findByRole('alert')).toHaveTextContent(es.mealTypes.color.errors.inUse);
      expect(onStale).toHaveBeenCalledOnce();
      expect(onChanged).not.toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();
      expect(screen.getByRole('radio', { name: 'Verde' })).toBeChecked();
      expect(screen.getByRole('button', { name: es.mealTypes.color.save })).toBeEnabled();
    });

    it('shows the new colors in use when the list arrives with the dialog open', async () => {
      changeColor.mockResolvedValue({ status: 'colorInUse' });
      const view = renderModal();
      await dialog();
      expect(screen.getByRole('radio', { name: 'Rosa' })).toBeEnabled();
      await choose('Rosa');
      await userEvent.click(save());
      await screen.findByRole('alert');

      view.rerender({ mealTypes: [vegetarian, glutenFree, mealType(3, 'Halal', 'pink')] });

      expect(screen.getByRole('radio', { name: /Rosa/u })).toBeDisabled();
      expect(screen.getByRole('radio', { name: /Rosa/u })).toHaveAccessibleDescription(
        'En uso: Halal',
      );
    });

    it('says the type no longer exists, asks for the list again and cannot be saved again', async () => {
      changeColor.mockResolvedValue({ status: 'notFound' });
      const { onStale } = renderModal();
      await dialog();
      await choose('Rosa');

      await userEvent.click(save());

      expect(await screen.findByRole('alert')).toHaveTextContent(
        es.mealTypes.color.errors.notFound,
      );
      expect(onStale).toHaveBeenCalledOnce();
      expect(save()).toBeDisabled();
    });

    it.each<[string, ChangeMealTypeColorOutcome]>([
      ['is unavailable', { status: 'unavailable' }],
      ['rejects the color', { status: 'validationError', details: [] }],
    ])(
      'shows the generic error and keeps the chosen color when the server %s',
      async (_label, outcome) => {
        changeColor.mockResolvedValue(outcome);
        const { onChanged, onStale } = renderModal();
        await dialog();
        await choose('Rosa');

        await userEvent.click(save());

        expect(await screen.findByRole('alert')).toHaveTextContent(
          es.mealTypes.color.errors.unavailable,
        );
        expect(screen.getByRole('radio', { name: 'Rosa' })).toBeChecked();
        expect(onChanged).not.toHaveBeenCalled();
        expect(onStale).not.toHaveBeenCalled();
        expect(save()).toBeEnabled();
      },
    );

    it('can try again after an error', async () => {
      changeColor
        .mockResolvedValueOnce({ status: 'unavailable' })
        .mockResolvedValueOnce({ status: 'changed', mealType: { ...vegetarian, color: 'pink' } });
      const { onChanged } = renderModal();
      await dialog();
      await choose('Rosa');
      await userEvent.click(save());
      await screen.findByRole('alert');

      await userEvent.click(save());

      await waitFor(() => {
        expect(onChanged).toHaveBeenCalledOnce();
      });
      expect(changeColor).toHaveBeenCalledTimes(2);
    });

    it('leaves through onForbidden when the server answers 403', async () => {
      changeColor.mockResolvedValue({ status: 'forbidden' });
      const { onForbidden } = renderModal();
      await dialog();
      await choose('Rosa');

      await userEvent.click(save());

      await waitFor(() => {
        expect(onForbidden).toHaveBeenCalledOnce();
      });
    });

    it('does nothing visible when the session is no longer valid', async () => {
      changeColor.mockResolvedValue({ status: 'unauthenticated' });
      const { onForbidden, onChanged } = renderModal();
      await dialog();
      await choose('Rosa');

      await userEvent.click(save());

      await waitFor(() => {
        expect(changeColor).toHaveBeenCalledOnce();
      });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(onForbidden).not.toHaveBeenCalled();
      expect(onChanged).not.toHaveBeenCalled();
    });
  });

  it('starts from scratch every time it opens, without the error of the previous time', async () => {
    changeColor.mockResolvedValue({ status: 'unavailable' });
    const view = renderModal();
    await dialog();
    await choose('Rosa');
    await userEvent.click(save());
    await screen.findByRole('alert');

    view.rerender({ show: false });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    view.rerender({ show: true });

    await dialog();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Verde' })).toBeChecked();
  });

  it('passes axe open, with colors in use and with an error', async () => {
    changeColor.mockResolvedValue({ status: 'colorInUse' });
    renderModal();
    await dialog();
    expect(await wcagViolations(document.body)).toEqual([]);

    await choose('Rosa');
    await userEvent.click(save());
    await screen.findByRole('alert');

    expect(await wcagViolations(document.body)).toEqual([]);
  });
});
