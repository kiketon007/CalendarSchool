import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import es from '../i18n/es.json';
import '../i18n/i18n';
import {
  mealTypesService,
  type CreateMealTypeOutcome,
  type MealType,
  type MealTypesOutcome,
} from '../services/mealTypesService';
import { sessionService, type SessionData } from '../services/sessionService';
import { SessionProvider } from '../session/SessionProvider';
import { mealTypeNameCases } from '../testSupport/mealTypeFixtures';
import { wcagViolations } from '../testSupport/wcag';
import { MealTypesSection } from './MealTypesSection';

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

function mealType(n: number, name: string): MealType {
  return {
    id: `0192f5a0-0000-7000-8000-0000000000f${String(n)}`,
    name,
    createdAt: '2026-12-19T09:30:00.000Z',
  };
}

const halal = mealType(1, 'Halal');
const vegetarian = mealType(2, 'Vegetariana');

function renderSection({ strict = false, onForbidden = vi.fn() } = {}) {
  const tree = (
    <MemoryRouter>
      <SessionProvider>
        <MealTypesSection onForbidden={onForbidden} />
      </SessionProvider>
    </MemoryRouter>
  );
  return { onForbidden, ...render(strict ? <StrictMode>{tree}</StrictMode> : tree) };
}

const pending = <T,>() => new Promise<T>(() => undefined);

const nameField = () => screen.findByLabelText(es.mealTypes.form.name);
const addButton = () => screen.getByRole('button', { name: es.mealTypes.form.add });

/** Escribe el nombre y pulsa «Añadir». */
async function add(name: string) {
  const field = await nameField();
  await userEvent.clear(field);
  if (name !== '') {
    await userEvent.type(field, name);
  }
  await userEvent.click(addButton());
}

describe('MealTypesSection', () => {
  let refresh: MockInstance<typeof sessionService.refresh>;
  let list: MockInstance<typeof mealTypesService.list>;
  let create: MockInstance<typeof mealTypesService.create>;

  beforeEach(() => {
    refresh = vi
      .spyOn(sessionService, 'refresh')
      .mockResolvedValue({ status: 'authenticated', data: sessionData });
    list = vi
      .spyOn(mealTypesService, 'list')
      .mockResolvedValue({ status: 'loaded', mealTypes: [halal, vegetarian] });
    create = vi.spyOn(mealTypesService, 'create');
  });

  afterEach(() => {
    refresh.mockRestore();
    list.mockRestore();
    create.mockRestore();
  });

  describe('list', () => {
    it('shows an accessible loading indicator and asks for the list once even in StrictMode', () => {
      list.mockReturnValue(pending<MealTypesOutcome>());

      renderSection({ strict: true });

      expect(screen.getByRole('status')).toHaveTextContent(es.mealTypes.loading);
      expect(list).toHaveBeenCalledOnce();
    });

    it('shows the title, the total in the header and the meal types in a labelled list', async () => {
      renderSection();

      const items = await screen.findByRole('list', { name: es.mealTypes.title });

      expect(screen.getByRole('region', { name: es.mealTypes.title })).toHaveTextContent(
        '2 tipos de comida',
      );
      expect(
        within(items)
          .getAllByRole('listitem')
          .map((item) => item.textContent),
      ).toEqual(['Halal', 'Vegetariana']);
    });

    it('uses the singular for a single meal type', async () => {
      list.mockResolvedValue({ status: 'loaded', mealTypes: [halal] });

      renderSection();

      expect(await screen.findByText('1 tipo de comida')).toBeInTheDocument();
    });

    it('sorts the list by the rules of Spanish even if the server sent it in another order', async () => {
      list.mockResolvedValue({
        status: 'loaded',
        mealTypes: [mealType(1, 'Ñoquis'), mealType(2, 'Normal'), mealType(3, 'Árabe')],
      });

      renderSection();

      const items = await screen.findByRole('list', { name: es.mealTypes.title });
      expect(
        within(items)
          .getAllByRole('listitem')
          .map((item) => item.textContent),
      ).toEqual(['Árabe', 'Normal', 'Ñoquis']);
    });

    it('has no buttons to edit, rename or delete a meal type', async () => {
      renderSection();

      await screen.findByRole('list', { name: es.mealTypes.title });

      expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
        es.mealTypes.form.add,
      ]);
    });

    it('says there are none yet and still offers the form', async () => {
      list.mockResolvedValue({ status: 'loaded', mealTypes: [] });

      renderSection();

      expect(await screen.findByText(es.mealTypes.empty)).toBeInTheDocument();
      expect(screen.queryByRole('list', { name: es.mealTypes.title })).not.toBeInTheDocument();
      expect(screen.queryByText(/^\d+ tipos? de comida$/)).not.toBeInTheDocument();
      expect(await nameField()).toBeInTheDocument();
    });

    it('shows an error with a retry button and loads the list when it works', async () => {
      list.mockResolvedValueOnce({ status: 'unavailable' });

      renderSection();

      expect(await screen.findByRole('alert')).toHaveTextContent(es.mealTypes.loadError);
      await userEvent.click(screen.getByRole('button', { name: es.mealTypes.retry }));

      expect(await screen.findByRole('list', { name: es.mealTypes.title })).toBeInTheDocument();
      expect(list).toHaveBeenCalledTimes(2);
    });

    it('leaves through onForbidden when the server answers 403', async () => {
      list.mockResolvedValue({ status: 'forbidden' });

      const { onForbidden } = renderSection();

      await waitFor(() => {
        expect(onForbidden).toHaveBeenCalledOnce();
      });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('does nothing visible when the session is no longer valid', async () => {
      list.mockResolvedValue({ status: 'unauthenticated' });

      const { onForbidden } = renderSection();

      await waitFor(() => {
        expect(list).toHaveBeenCalledOnce();
      });
      expect(onForbidden).not.toHaveBeenCalled();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('does not update anything when the answer arrives after it was closed', async () => {
      let resolve: (outcome: MealTypesOutcome) => void = () => undefined;
      list.mockReturnValue(
        new Promise<MealTypesOutcome>((done) => {
          resolve = done;
        }),
      );
      const { unmount, onForbidden } = renderSection();

      unmount();
      resolve({ status: 'forbidden' });
      await Promise.resolve();

      expect(onForbidden).not.toHaveBeenCalled();
    });
  });

  describe('adding', () => {
    it('adds the meal type in its place without asking for the list again, empties the field and keeps the focus', async () => {
      const sinGluten = mealType(3, 'Sin gluten');
      create.mockResolvedValue({ status: 'created', mealType: sinGluten });
      renderSection();
      await screen.findByRole('list', { name: es.mealTypes.title });

      await add('Sin gluten');

      const items = await screen.findByRole('list', { name: es.mealTypes.title });
      await waitFor(() => {
        expect(
          within(items)
            .getAllByRole('listitem')
            .map((item) => item.textContent),
        ).toEqual(['Halal', 'Sin gluten', 'Vegetariana']);
      });
      expect(create).toHaveBeenCalledExactlyOnceWith(expect.any(Function), 'Sin gluten');
      expect(list).toHaveBeenCalledOnce();
      const field = await nameField();
      expect(field).toHaveValue('');
      expect(field).toHaveFocus();
      expect(screen.getByRole('status')).toHaveTextContent('Tipo de comida «Sin gluten» añadido');
      expect(screen.getByRole('region', { name: es.mealTypes.title })).toHaveTextContent(
        '3 tipos de comida',
      );
    });

    it('adds the first one to an empty list and updates the empty message and the total', async () => {
      list.mockResolvedValue({ status: 'loaded', mealTypes: [] });
      create.mockResolvedValue({ status: 'created', mealType: halal });
      renderSection();
      await screen.findByText(es.mealTypes.empty);

      await add('Halal');

      expect(await screen.findByRole('list', { name: es.mealTypes.title })).toHaveTextContent(
        'Halal',
      );
      expect(screen.queryByText(es.mealTypes.empty)).not.toBeInTheDocument();
      expect(screen.getByText('1 tipo de comida')).toBeInTheDocument();
    });

    it('sends the name clean: without the outer spaces and with single inner spaces', async () => {
      create.mockResolvedValue({ status: 'created', mealType: mealType(3, 'Sin gluten') });
      renderSection();

      await add('  Sin    gluten ');

      await waitFor(() => {
        expect(create).toHaveBeenCalledExactlyOnceWith(expect.any(Function), 'Sin gluten');
      });
    });

    it('announces the name the server returned as plain text', async () => {
      create.mockResolvedValue({ status: 'created', mealType: mealType(3, '<b>Halal</b>') });
      renderSection();

      await add('x');

      const status = await screen.findByRole('status');
      expect(status).toHaveTextContent('Tipo de comida «<b>Halal</b>» añadido');
      // Un nombre de 100 caracteres sin espacios debe partirse y no desbordar la pantalla de 360 px.
      expect(status).toHaveClass('text-break');
    });

    it('clears the confirmation when another add is attempted', async () => {
      create
        .mockResolvedValueOnce({ status: 'created', mealType: mealType(3, 'Sin gluten') })
        .mockResolvedValueOnce({ status: 'alreadyExists' });
      renderSection();

      await add('Sin gluten');
      await screen.findByRole('status');
      await add('Sin gluten');

      await waitFor(() => {
        expect(screen.queryByRole('status')).not.toBeInTheDocument();
      });
    });
  });

  describe('validation in the browser', () => {
    const cases = mealTypeNameCases();
    const invalid = cases.invalid.filter(
      ({ value }) => value === undefined || typeof value === 'string',
    );

    it.each([
      ['empty', '', 'REQUIRED'],
      ['only spaces', '   ', 'REQUIRED'],
      ['101 characters', 'a'.repeat(101), 'INVALID_LENGTH'],
    ])(
      'shows the error under the field, focuses it and sends nothing when it is %s',
      async (_label, name, code) => {
        renderSection();
        await screen.findByRole('list', { name: es.mealTypes.title });

        await add(name);

        const field = await nameField();
        const message = es.mealTypes.errors[code as 'REQUIRED' | 'INVALID_LENGTH'];
        expect(screen.getByText(message)).toBeInTheDocument();
        expect(field).toHaveAttribute('aria-invalid', 'true');
        expect(field).toHaveAccessibleDescription(message);
        expect(field).toHaveFocus();
        expect(create).not.toHaveBeenCalled();
      },
    );

    it.each(invalid.map(({ value, code }) => [JSON.stringify(value)?.slice(0, 30), value, code]))(
      'rejects the shared-table example %s with %s',
      async (_label, value, code) => {
        renderSection();
        await screen.findByRole('list', { name: es.mealTypes.title });
        const field = await nameField();

        // `userEvent.type` interpreta `{` y `[`: el valor se pone de una vez.
        await userEvent.click(field);
        if (value !== undefined && value !== '') {
          await userEvent.paste(value as string);
        }
        await userEvent.click(addButton());

        expect(create).not.toHaveBeenCalled();
        expect(
          screen.getByText(es.mealTypes.errors[code as keyof typeof es.mealTypes.errors]),
        ).toBeInTheDocument();
      },
    );

    it('removes the error when a later add is valid', async () => {
      create.mockResolvedValue({ status: 'created', mealType: mealType(3, 'Sin gluten') });
      renderSection();
      await add('');
      expect(screen.getByText(es.mealTypes.errors.REQUIRED)).toBeInTheDocument();

      await add('Sin gluten');

      await waitFor(() => {
        expect(screen.queryByText(es.mealTypes.errors.REQUIRED)).not.toBeInTheDocument();
      });
      expect(await nameField()).not.toHaveAttribute('aria-invalid', 'true');
    });
  });

  describe('server errors', () => {
    it('marks the field with the duplicate message, focuses it and keeps what was typed', async () => {
      create.mockResolvedValue({ status: 'alreadyExists' });
      renderSection();
      await screen.findByRole('list', { name: es.mealTypes.title });

      await add('vegetariana ');

      const field = await nameField();
      expect(await screen.findByText(es.mealTypes.errors.alreadyExists)).toBeInTheDocument();
      expect(field).toHaveAttribute('aria-invalid', 'true');
      expect(field).toHaveFocus();
      expect(field).toHaveValue('vegetariana ');
      expect(
        within(screen.getByRole('list', { name: es.mealTypes.title })).getAllByRole('listitem'),
      ).toHaveLength(2);
    });

    it.each([
      ['REQUIRED', es.mealTypes.errors.REQUIRED],
      ['INVALID_LENGTH', es.mealTypes.errors.INVALID_LENGTH],
      ['INVALID_CHARACTERS', es.mealTypes.errors.INVALID_CHARACTERS],
    ] as const)('marks the field with the %s the server returns', async (code, message) => {
      create.mockResolvedValue({ status: 'validationError', details: [{ field: 'name', code }] });
      renderSection();

      await add('Halal');

      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(await nameField()).toHaveFocus();
    });

    it('shows a general error when the server rejects a field that is not the name', async () => {
      create.mockResolvedValue({
        status: 'validationError',
        details: [{ field: 'other', code: 'REQUIRED' }],
      });
      renderSection();

      await add('Halal');

      expect(await screen.findByRole('alert')).toHaveTextContent(
        es.mealTypes.errors.createUnavailable,
      );
    });

    it('shows a general alert and keeps what was typed when the add fails', async () => {
      create.mockResolvedValue({ status: 'unavailable' });
      renderSection();

      await add('Halal');

      expect(await screen.findByRole('alert')).toHaveTextContent(
        es.mealTypes.errors.createUnavailable,
      );
      expect(await nameField()).toHaveValue('Halal');
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    it('leaves through onForbidden when the add is answered with 403', async () => {
      create.mockResolvedValue({ status: 'forbidden' });
      const { onForbidden } = renderSection();

      await add('Halal');

      await waitFor(() => {
        expect(onForbidden).toHaveBeenCalledOnce();
      });
    });

    it('does nothing visible when the session ends during the add', async () => {
      create.mockResolvedValue({ status: 'unauthenticated' });
      const { onForbidden } = renderSection();

      await add('Halal');

      await waitFor(() => {
        expect(create).toHaveBeenCalledOnce();
      });
      expect(onForbidden).not.toHaveBeenCalled();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('does not update anything when the answer arrives after it was closed', async () => {
      let resolve: (outcome: CreateMealTypeOutcome) => void = () => undefined;
      create.mockReturnValue(
        new Promise<CreateMealTypeOutcome>((done) => {
          resolve = done;
        }),
      );
      const { unmount, onForbidden } = renderSection();
      await add('Halal');

      unmount();
      resolve({ status: 'forbidden' });
      await Promise.resolve();

      expect(onForbidden).not.toHaveBeenCalled();
    });
  });

  describe('double submit', () => {
    it('sends one request and disables the button while it is pending', async () => {
      create.mockReturnValue(pending<CreateMealTypeOutcome>());
      renderSection();
      const field = await nameField();
      await userEvent.type(field, 'Halal');

      await userEvent.dblClick(addButton());

      expect(create).toHaveBeenCalledOnce();
      expect(screen.getByRole('button', { name: es.mealTypes.form.adding })).toBeDisabled();
    });
  });

  it('has no accessibility violations empty, with meal types and with an error in the field', async () => {
    list.mockResolvedValueOnce({ status: 'loaded', mealTypes: [] });
    const { container } = renderSection();
    await screen.findByText(es.mealTypes.empty);
    const empty = await wcagViolations(container);

    create.mockResolvedValue({ status: 'created', mealType: halal });
    await add('Halal');
    await screen.findByRole('list', { name: es.mealTypes.title });
    const withList = await wcagViolations(container);

    await add('');
    await screen.findByText(es.mealTypes.errors.REQUIRED);
    const withError = await wcagViolations(container);

    expect(empty).toEqual([]);
    expect(withList).toEqual([]);
    expect(withError).toEqual([]);
  });
});
