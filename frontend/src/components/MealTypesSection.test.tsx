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
  type MealTypeColor,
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

function mealType(n: number, name: string, color: MealTypeColor = 'blue'): MealType {
  return {
    id: `0192f5a0-0000-7000-8000-0000000000f${String(n).padStart(2, '0')}`,
    name,
    color,
    isDefault: false,
    createdAt: '2026-12-19T09:30:00.000Z',
  };
}

const halal = mealType(1, 'Halal', 'blue');
const vegetarian = mealType(2, 'Vegetariana', 'indigo');

/** Un colegio con un tipo por cada color de la paleta, `count` de ellos. */
const PALETTE: MealTypeColor[] = [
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
];
const schoolWith = (count: number) =>
  PALETTE.slice(0, count).map((color, index) =>
    mealType(index + 1, `Tipo ${String(index + 1)}`, color),
  );

/** Los nombres de los tipos de una lista, en el orden en que se ven. */
const namesIn = (list: HTMLElement) =>
  within(list)
    .getAllByTestId('meal-type-name')
    .map((name) => name.textContent);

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
  let changeColor: MockInstance<typeof mealTypesService.changeColor>;
  let setDefault: MockInstance<typeof mealTypesService.setDefault>;

  beforeEach(() => {
    refresh = vi
      .spyOn(sessionService, 'refresh')
      .mockResolvedValue({ status: 'authenticated', data: sessionData });
    list = vi
      .spyOn(mealTypesService, 'list')
      .mockResolvedValue({ status: 'loaded', mealTypes: [halal, vegetarian] });
    create = vi.spyOn(mealTypesService, 'create');
    changeColor = vi.spyOn(mealTypesService, 'changeColor');
    setDefault = vi.spyOn(mealTypesService, 'setDefault');
  });

  afterEach(() => {
    refresh.mockRestore();
    list.mockRestore();
    create.mockRestore();
    changeColor.mockRestore();
    setDefault.mockRestore();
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
      expect(namesIn(items)).toEqual(['Halal', 'Vegetariana']);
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
      expect(namesIn(items)).toEqual(['Árabe', 'Normal', 'Ñoquis']);
    });

    it('has no buttons to edit the name or delete a meal type, only to add, to mark the default and to change the color', async () => {
      renderSection();

      await screen.findByRole('list', { name: es.mealTypes.title });

      expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
        es.mealTypes.form.add,
        es.mealTypes.default.mark,
        es.mealTypes.color.change,
        es.mealTypes.default.mark,
        es.mealTypes.color.change,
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
        expect(namesIn(items)).toEqual(['Halal', 'Sin gluten', 'Vegetariana']);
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

  describe('colors', () => {
    it('shows each meal type with a decorative swatch and the name of its color written next to it', async () => {
      renderSection();

      const items = await screen.findByRole('list', { name: es.mealTypes.title });
      const [first, second] = within(items).getAllByRole('listitem') as [HTMLElement, HTMLElement];

      expect(first).toHaveTextContent('Azul');
      expect(second).toHaveTextContent('Añil');
      expect(within(items).queryByRole('img')).not.toBeInTheDocument();
    });

    it('gives each row a button named after its meal type', async () => {
      renderSection();

      await screen.findByRole('list', { name: es.mealTypes.title });

      expect(screen.getByRole('button', { name: 'Cambiar color de Halal' })).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Cambiar color de Vegetariana' }),
      ).toBeInTheDocument();
    });

    it('shows the color of the meal type that was just added', async () => {
      create.mockResolvedValue({
        status: 'created',
        mealType: mealType(3, 'Sin gluten', 'purple'),
      });
      renderSection();
      await screen.findByRole('list', { name: es.mealTypes.title });

      await add('Sin gluten');

      const items = await screen.findByRole('list', { name: es.mealTypes.title });
      await waitFor(() => {
        expect(within(items).getByText('Sin gluten').closest('li')).toHaveTextContent('Morado');
      });
    });
  });

  describe('the maximum of 12 meal types', () => {
    it('leaves the form enabled with fewer than 12 and shows no warning', async () => {
      list.mockResolvedValue({ status: 'loaded', mealTypes: schoolWith(11) });
      renderSection();

      await screen.findByRole('list', { name: es.mealTypes.title });

      expect(await nameField()).toBeEnabled();
      expect(addButton()).toBeEnabled();
      expect(screen.queryByText(/máximo de 12/u)).not.toBeInTheDocument();
    });

    it('disables the field and the button with 12 and explains it, linked to the field', async () => {
      list.mockResolvedValue({ status: 'loaded', mealTypes: schoolWith(12) });
      renderSection();

      await screen.findByRole('list', { name: es.mealTypes.title });

      const field = await nameField();
      expect(field).toBeDisabled();
      expect(addButton()).toBeDisabled();
      expect(
        screen.getByText('Has llegado al máximo de 12 tipos de comida, uno por color'),
      ).toBeInTheDocument();
      expect(field).toHaveAccessibleDescription(
        'Has llegado al máximo de 12 tipos de comida, uno por color',
      );
    });

    it('disables the form after adding the twelfth', async () => {
      list.mockResolvedValue({ status: 'loaded', mealTypes: schoolWith(11) });
      create.mockResolvedValue({ status: 'created', mealType: mealType(12, 'Kosher', 'gray') });
      renderSection();
      await screen.findByRole('list', { name: es.mealTypes.title });

      await add('Kosher');

      await waitFor(() => {
        expect(addButton()).toBeDisabled();
      });
      expect(await nameField()).toBeDisabled();
      expect(screen.getByText(/máximo de 12/u)).toBeInTheDocument();
    });

    it('answers a limit reached by the server with an alert, keeps what was typed and asks for the list again', async () => {
      list
        .mockResolvedValueOnce({ status: 'loaded', mealTypes: schoolWith(11) })
        .mockResolvedValue({ status: 'loaded', mealTypes: schoolWith(12) });
      create.mockResolvedValue({ status: 'limitReached' });
      renderSection();
      await screen.findByRole('list', { name: es.mealTypes.title });

      await add('Kosher');

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('Has llegado al máximo de 12 tipos de comida, uno por color');
      await waitFor(() => {
        expect(list).toHaveBeenCalledTimes(2);
      });
      await waitFor(() => {
        expect(addButton()).toBeDisabled();
      });
      expect(await nameField()).toHaveValue('Kosher');
      expect(screen.getAllByText(/máximo de 12/u)).toHaveLength(1);
    });
  });

  describe('the default meal type (US-CONFIG-MEALS_e)', () => {
    const markHalal = () =>
      screen.findByRole('button', { name: 'Marcar Halal como predeterminado' });

    it('shows «Predeterminado» as text in the row of the default and a button on every row', async () => {
      list.mockResolvedValue({
        status: 'loaded',
        mealTypes: [{ ...halal, isDefault: true }, vegetarian],
      });
      renderSection();

      const items = await screen.findByRole('list', { name: es.mealTypes.title });
      const [first, second] = within(items).getAllByRole('listitem') as [HTMLElement, HTMLElement];

      expect(first).toHaveTextContent(es.mealTypes.default.badge);
      expect(second).not.toHaveTextContent(es.mealTypes.default.badge);
      expect(
        within(first).getByRole('button', { name: 'Quitar Halal como predeterminado' }),
      ).toHaveTextContent(es.mealTypes.default.unmark);
      expect(
        within(second).getByRole('button', { name: 'Marcar Vegetariana como predeterminado' }),
      ).toHaveTextContent(es.mealTypes.default.mark);
    });

    it('marks a type, updates the row without asking for the list again and announces it', async () => {
      setDefault.mockResolvedValue({ status: 'changed', mealType: { ...halal, isDefault: true } });
      renderSection();

      await userEvent.click(await markHalal());

      expect(setDefault).toHaveBeenCalledExactlyOnceWith(expect.any(Function), halal.id, true);
      const items = screen.getByRole('list', { name: es.mealTypes.title });
      expect(within(items).getAllByRole('listitem')[0]).toHaveTextContent(
        es.mealTypes.default.badge,
      );
      expect(screen.getByRole('status')).toHaveTextContent(
        '«Halal» es ahora el tipo de comida predeterminado',
      );
      expect(list).toHaveBeenCalledOnce();
      await waitFor(() => {
        expect(
          screen.getByRole('button', { name: 'Quitar Halal como predeterminado' }),
        ).toHaveFocus();
      });
    });

    it('moves the mark: the previous default stops showing it', async () => {
      list.mockResolvedValue({
        status: 'loaded',
        mealTypes: [{ ...halal, isDefault: true }, vegetarian],
      });
      setDefault.mockResolvedValue({
        status: 'changed',
        mealType: { ...vegetarian, isDefault: true },
      });
      renderSection();

      await userEvent.click(
        await screen.findByRole('button', { name: 'Marcar Vegetariana como predeterminado' }),
      );

      const [first, second] = within(
        screen.getByRole('list', { name: es.mealTypes.title }),
      ).getAllByRole('listitem') as [HTMLElement, HTMLElement];
      expect(first).not.toHaveTextContent(es.mealTypes.default.badge);
      expect(second).toHaveTextContent(es.mealTypes.default.badge);
      expect(
        within(first).getByRole('button', { name: 'Marcar Halal como predeterminado' }),
      ).toBeInTheDocument();
    });

    it('removes the default and announces it', async () => {
      list.mockResolvedValue({
        status: 'loaded',
        mealTypes: [{ ...halal, isDefault: true }, vegetarian],
      });
      setDefault.mockResolvedValue({ status: 'changed', mealType: halal });
      renderSection();

      await userEvent.click(
        await screen.findByRole('button', { name: 'Quitar Halal como predeterminado' }),
      );

      expect(setDefault).toHaveBeenCalledExactlyOnceWith(expect.any(Function), halal.id, false);
      expect(screen.getByRole('status')).toHaveTextContent(
        '«Halal» ya no es el tipo de comida predeterminado',
      );
      expect(screen.queryByText(es.mealTypes.default.badge)).not.toBeInTheDocument();
    });

    it('sends a single request when the button is pressed twice and disables it meanwhile', async () => {
      setDefault.mockReturnValue(pending());
      renderSection();
      const button = await markHalal();

      await userEvent.dblClick(button);

      expect(setDefault).toHaveBeenCalledOnce();
      expect(button).toBeDisabled();
    });

    it('shows an alert and keeps the list when it fails, and the button is available again', async () => {
      setDefault.mockResolvedValue({ status: 'unavailable' });
      renderSection();

      await userEvent.click(await markHalal());

      expect(await screen.findByRole('alert')).toHaveTextContent(
        es.mealTypes.default.errors.unavailable,
      );
      expect(screen.queryByText(es.mealTypes.default.badge)).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Marcar Halal como predeterminado' }),
      ).toBeEnabled();
    });

    it('shows an alert and asks for the list again when the type no longer exists', async () => {
      setDefault.mockResolvedValue({ status: 'notFound' });
      renderSection();

      await userEvent.click(await markHalal());

      expect(await screen.findByRole('alert')).toHaveTextContent(
        es.mealTypes.default.errors.notFound,
      );
      await waitFor(() => {
        expect(list).toHaveBeenCalledTimes(2);
      });
    });

    it('leaves through onForbidden when the role was lost', async () => {
      setDefault.mockResolvedValue({ status: 'forbidden' });
      const { onForbidden } = renderSection();

      await userEvent.click(await markHalal());

      await waitFor(() => {
        expect(onForbidden).toHaveBeenCalledOnce();
      });
    });

    it('has no accessibility violations with a default marked', async () => {
      list.mockResolvedValue({
        status: 'loaded',
        mealTypes: [{ ...halal, isDefault: true }, vegetarian],
      });
      const { container } = renderSection();
      await screen.findByRole('list', { name: es.mealTypes.title });

      expect(await wcagViolations(container)).toEqual([]);
    });
  });

  describe('changing the color', () => {
    const openFor = async (name: string) => {
      await screen.findByRole('list', { name: es.mealTypes.title });
      await userEvent.click(screen.getByRole('button', { name: `Cambiar color de ${name}` }));
      return screen.findByRole('dialog');
    };

    it('opens the dialog of the meal type with its color selected', async () => {
      renderSection();

      const dialog = await openFor('Halal');

      expect(dialog).toHaveAccessibleName('Color de Halal');
      expect(within(dialog).getByRole('radio', { name: 'Azul' })).toBeChecked();
      expect(within(dialog).getByRole('radio', { name: /Añil/u })).toBeDisabled();
    });

    it('updates the row without asking for the list again, announces it and returns the focus to the button', async () => {
      changeColor.mockResolvedValue({ status: 'changed', mealType: { ...halal, color: 'orange' } });
      renderSection();
      const dialog = await openFor('Halal');

      await userEvent.click(within(dialog).getByRole('radio', { name: 'Naranja' }));
      await userEvent.click(within(dialog).getByRole('button', { name: es.mealTypes.color.save }));

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
      const items = screen.getByRole('list', { name: es.mealTypes.title });
      expect(within(items).getAllByRole('listitem')[0]).toHaveTextContent('Naranja');
      expect(screen.getByRole('status')).toHaveTextContent('Color de «Halal» cambiado a Naranja');
      expect(list).toHaveBeenCalledOnce();
      expect(changeColor).toHaveBeenCalledExactlyOnceWith(expect.any(Function), halal.id, 'orange');
      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Cambiar color de Halal' })).toHaveFocus();
      });
    });

    it('closes without sending anything when it is cancelled', async () => {
      renderSection();
      const dialog = await openFor('Halal');
      await userEvent.click(within(dialog).getByRole('radio', { name: 'Naranja' }));

      await userEvent.click(
        within(dialog).getByRole('button', { name: es.mealTypes.color.cancel }),
      );

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
      expect(changeColor).not.toHaveBeenCalled();
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Cambiar color de Halal' })).toHaveFocus();
    });

    it('asks for the list again and refreshes the colors in use when another administrator took the color', async () => {
      list
        .mockResolvedValueOnce({ status: 'loaded', mealTypes: [halal, vegetarian] })
        .mockResolvedValue({
          status: 'loaded',
          mealTypes: [halal, vegetarian, mealType(3, 'Sin gluten', 'orange')],
        });
      changeColor.mockResolvedValue({ status: 'colorInUse' });
      renderSection();
      const dialog = await openFor('Halal');
      await userEvent.click(within(dialog).getByRole('radio', { name: 'Naranja' }));

      await userEvent.click(within(dialog).getByRole('button', { name: es.mealTypes.color.save }));

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        es.mealTypes.color.errors.inUse,
      );
      await waitFor(() => {
        expect(within(dialog).getByRole('radio', { name: /Naranja/u })).toBeDisabled();
      });
      expect(within(dialog).getByRole('radio', { name: /Naranja/u })).toHaveAccessibleDescription(
        'En uso: Sin gluten',
      );
      expect(list).toHaveBeenCalledTimes(2);
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    it('leaves through onForbidden when the change is answered with 403', async () => {
      changeColor.mockResolvedValue({ status: 'forbidden' });
      const { onForbidden } = renderSection();
      const dialog = await openFor('Halal');
      await userEvent.click(within(dialog).getByRole('radio', { name: 'Naranja' }));

      await userEvent.click(within(dialog).getByRole('button', { name: es.mealTypes.color.save }));

      await waitFor(() => {
        expect(onForbidden).toHaveBeenCalledOnce();
      });
    });

    it('keeps the dialog open with the error and the chosen color when the change fails', async () => {
      changeColor.mockResolvedValue({ status: 'unavailable' });
      renderSection();
      const dialog = await openFor('Halal');
      await userEvent.click(within(dialog).getByRole('radio', { name: 'Naranja' }));

      await userEvent.click(within(dialog).getByRole('button', { name: es.mealTypes.color.save }));

      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        es.mealTypes.color.errors.unavailable,
      );
      expect(within(dialog).getByRole('radio', { name: 'Naranja' })).toBeChecked();
      const items = screen.getByRole('list', { name: es.mealTypes.title });
      expect(within(items).getAllByRole('listitem')[0]).toHaveTextContent('Azul');
    });

    it('clears the announcement of an add when the color is changed, and the other way round', async () => {
      create.mockResolvedValue({
        status: 'created',
        mealType: mealType(3, 'Sin gluten', 'purple'),
      });
      changeColor.mockResolvedValue({ status: 'changed', mealType: { ...halal, color: 'orange' } });
      renderSection();
      await screen.findByRole('list', { name: es.mealTypes.title });
      await add('Sin gluten');
      expect(await screen.findByRole('status')).toHaveTextContent('añadido');

      await userEvent.click(screen.getByRole('button', { name: 'Cambiar color de Halal' }));
      const dialog = await screen.findByRole('dialog');
      await userEvent.click(within(dialog).getByRole('radio', { name: 'Naranja' }));
      await userEvent.click(within(dialog).getByRole('button', { name: es.mealTypes.color.save }));

      await waitFor(() => {
        expect(screen.getByRole('status')).toHaveTextContent('cambiado a Naranja');
      });
      expect(screen.getAllByRole('status')).toHaveLength(1);
    });
  });

  it('has no accessibility violations with the form disabled by the maximum and with the dialog open', async () => {
    list.mockResolvedValue({ status: 'loaded', mealTypes: schoolWith(12) });
    renderSection();
    await screen.findByRole('list', { name: es.mealTypes.title });
    const disabled = await wcagViolations(document.body);

    await userEvent.click(screen.getByRole('button', { name: 'Cambiar color de Tipo 1' }));
    await screen.findByRole('dialog');
    const withDialog = await wcagViolations(document.body);

    expect(disabled).toEqual([]);
    expect(withDialog).toEqual([]);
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
