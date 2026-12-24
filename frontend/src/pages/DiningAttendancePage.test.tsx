import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { RouterProvider, Route, Routes, createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import es from '../i18n/es.json';
import i18n from '../i18n/i18n';
import { diningAttendanceService } from '../services/diningAttendanceService';
import { mealTypesService, type MealType } from '../services/mealTypesService';
import { sessionService } from '../services/sessionService';
import { SessionProvider } from '../session/SessionProvider';
import {
  ANA_ID,
  CLASS_A_ID,
  GLUTEN_FREE,
  PABLO_ID,
  VEGETARIAN,
  attendanceOf,
  sessionOf,
} from '../testSupport/dining';
import { wcagViolations } from '../testSupport/wcag';
import { SUBJECT_COLOR_STYLES } from '../utils/subjectColors';
import { DiningAttendancePage } from './DiningAttendancePage';

const texts = es.dining.attendance.panel;
const TODAY = '2026-11-10';

describe('DiningAttendancePage', () => {
  let refresh: MockInstance<typeof sessionService.refresh>;
  let today: MockInstance<typeof diningAttendanceService.today>;
  let getPanel: MockInstance<typeof diningAttendanceService.getPanel>;
  let save: MockInstance<typeof diningAttendanceService.save>;
  let listMealTypes: MockInstance<typeof mealTypesService.list>;

  function signInAs(role: 'ADMIN' | 'MEMBER') {
    refresh.mockResolvedValue({ status: 'authenticated', data: sessionOf(role) });
  }

  beforeEach(() => {
    refresh = vi.spyOn(sessionService, 'refresh');
    signInAs('MEMBER');
    today = vi.spyOn(diningAttendanceService, 'today');
    today.mockResolvedValue({
      status: 'loaded',
      today: { date: TODAY, status: 'OPEN', attendees: 0 },
    });
    getPanel = vi.spyOn(diningAttendanceService, 'getPanel');
    getPanel.mockResolvedValue({ status: 'loaded', attendance: attendanceOf() });
    save = vi.spyOn(diningAttendanceService, 'save');
    listMealTypes = vi.spyOn(mealTypesService, 'list');
    listMealTypes.mockResolvedValue({ status: 'loaded', mealTypes: [] });
  });

  afterEach(async () => {
    refresh.mockRestore();
    today.mockRestore();
    getPanel.mockRestore();
    save.mockRestore();
    listMealTypes.mockRestore();
    await i18n.changeLanguage('es');
  });

  function renderPage(entry = `/comedor/asistencia/${CLASS_A_ID}`, strict = false) {
    const router = createMemoryRouter(
      [
        {
          path: '*',
          element: (
            <SessionProvider>
              <Routes>
                <Route path="/comedor/asistencia/:classId" element={<DiningAttendancePage />} />
                <Route path="/comedor" element={<p>Comedor</p>} />
              </Routes>
            </SessionProvider>
          ),
        },
      ],
      { initialEntries: [entry] },
    );
    const view = render(
      strict ? (
        <StrictMode>
          <RouterProvider router={router} />
        </StrictMode>
      ) : (
        <RouterProvider router={router} />
      ),
    );
    return { router, ...view };
  }

  const checkbox = (name: RegExp) => screen.findByRole('checkbox', { name });

  it('shows the students with dining by surname and nobody marked', async () => {
    renderPage();

    expect(
      await screen.findByRole('heading', { level: 1, name: /1º Primaria · A/u }),
    ).toBeInTheDocument();
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes.map((box) => (box as HTMLInputElement).labels?.[0]?.textContent)).toEqual([
      'Luis Abad',
      'Ana Zapata',
    ]);
    expect(boxes.every((box) => !(box as HTMLInputElement).checked)).toBe(true);
    expect(screen.getByText(texts.notSaved)).toBeInTheDocument();
    expect(getPanel).toHaveBeenCalledWith(expect.any(Function), CLASS_A_ID, TODAY);
  });

  describe('meal type and scholarship (US-COMEDOR-9)', () => {
    it('shows the meal type next to the name as a chip with the color of its style', async () => {
      renderPage();

      const ana = (await checkbox(/Ana Zapata/u)).closest('li') as HTMLElement;
      const chip = within(ana).getByText(GLUTEN_FREE.name);
      expect(chip).toHaveStyle({
        backgroundColor: SUBJECT_COLOR_STYLES.orange.background,
        color: SUBJECT_COLOR_STYLES.orange.text,
      });
    });

    it('describes the checkbox with the chip, so a screen reader says the name and then the type', async () => {
      renderPage();

      const box = await checkbox(/Ana Zapata/u);

      expect(box).toHaveAccessibleName('Ana Zapata');
      expect(box).toHaveAccessibleDescription(GLUTEN_FREE.name);
    });

    it('shows no chip and no empty text for a student without a meal type', async () => {
      renderPage();

      const luis = (await checkbox(/Luis Abad/u)).closest('li') as HTMLElement;

      expect(luis).toHaveTextContent(/^Luis Abad$/u);
      expect(await checkbox(/Luis Abad/u)).not.toHaveAttribute('aria-describedby');
    });

    it('never shows the scholarship: no text, no icon and no background', async () => {
      renderPage();
      await checkbox(/Ana Zapata/u);

      expect(screen.queryByText('Beca')).not.toBeInTheDocument();
      expect(document.querySelector('.cs-attendance-row--scholarship')).toBeNull();
    });

    it.each(['ADMIN', 'MEMBER'] as const)('shows the same chips to a %s', async (role) => {
      signInAs(role);
      renderPage();

      const ana = (await checkbox(/Ana Zapata/u)).closest('li') as HTMLElement;

      expect(within(ana).getByText(GLUTEN_FREE.name)).toBeInTheDocument();
    });

    it('breaks a very long meal type name instead of overflowing the row', async () => {
      const longName = 'Sin gluten ni lactosa ni huevo '.repeat(3).trim();
      getPanel.mockResolvedValue({
        status: 'loaded',
        attendance: attendanceOf({
          students: [
            {
              ...attendanceOf().students[1]!,
              mealType: { ...GLUTEN_FREE, name: longName },
            },
          ],
        }),
      });
      renderPage();

      await checkbox(/Ana Zapata/u);

      expect(screen.getByText(longName)).toHaveClass('text-break');
    });
  });

  it('asks for today and the panel once even when StrictMode runs the effect twice', async () => {
    renderPage(undefined, true);

    await checkbox(/Luis Abad/u);

    expect(today).toHaveBeenCalledTimes(1);
    expect(getPanel).toHaveBeenCalledTimes(1);
  });

  it('counts the attendees, marks everyone and lets one be unmarked before saving', async () => {
    const user = userEvent.setup();
    renderPage();
    await checkbox(/Luis Abad/u);
    expect(screen.getByTestId('dining-attendance-count')).toHaveTextContent('0 de 2 asistentes');

    await user.click(screen.getByRole('button', { name: texts.markAll }));
    expect(screen.getByTestId('dining-attendance-count')).toHaveTextContent('2 de 2 asistentes');
    await user.click(await checkbox(/Luis Abad/u));

    expect(screen.getByTestId('dining-attendance-count')).toHaveTextContent('1 de 2 asistentes');
    expect(await checkbox(/Ana Zapata/u)).toBeChecked();
    expect(await checkbox(/Luis Abad/u)).not.toBeChecked();
  });

  it('saves only the changed students and shows the list as saved', async () => {
    const user = userEvent.setup();
    save.mockResolvedValue({
      status: 'saved',
      attendance: attendanceOf({
        listSaved: true,
        savedAt: '2026-11-10T09:12:00.000Z',
        students: attendanceOf().students.map((s) =>
          s.id === ANA_ID ? { ...s, attended: true } : s,
        ),
      }),
    });
    renderPage();
    await user.click(await checkbox(/Ana Zapata/u));

    await user.click(screen.getByRole('button', { name: texts.save }));

    expect(save).toHaveBeenCalledExactlyOnceWith(expect.any(Function), CLASS_A_ID, TODAY, {
      changes: [{ studentId: ANA_ID, attended: true }],
      removals: [],
    });
    expect(await screen.findByText(texts.savedNotice)).toBeInTheDocument();
    expect(screen.getByTestId('dining-attendance-saved')).toHaveTextContent(
      /Lista guardada a las \d{2}:\d{2}/u,
    );
    expect(screen.getByRole('button', { name: texts.save })).toBeDisabled();
  });

  it('lets the empty list be saved when nobody has been marked and the list does not exist yet', async () => {
    const user = userEvent.setup();
    save.mockResolvedValue({
      status: 'saved',
      attendance: attendanceOf({ listSaved: true, savedAt: '2026-11-10T09:12:00.000Z' }),
    });
    renderPage();
    await checkbox(/Luis Abad/u);

    await user.click(screen.getByRole('button', { name: texts.save }));

    expect(save).toHaveBeenCalledWith(expect.any(Function), CLASS_A_ID, TODAY, {
      changes: [],
      removals: [],
    });
    expect(await screen.findByText(texts.savedNotice)).toBeInTheDocument();
  });

  it('sends a single request when the button is pressed twice', async () => {
    const user = userEvent.setup();
    let finish: (value: Awaited<ReturnType<typeof diningAttendanceService.save>>) => void = () =>
      undefined;
    save.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    renderPage();
    await user.click(await checkbox(/Ana Zapata/u));
    const button = screen.getByRole('button', { name: texts.save });

    await user.dblClick(button);

    expect(save).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: texts.saving })).toBeDisabled();
    finish({ status: 'unavailable' });
    await screen.findByRole('alert');
  });

  it('keeps the marks and unlocks the button when saving fails', async () => {
    const user = userEvent.setup();
    save.mockResolvedValue({ status: 'unavailable' });
    renderPage();
    await user.click(await checkbox(/Ana Zapata/u));

    await user.click(screen.getByRole('button', { name: texts.save }));

    expect(await screen.findByRole('alert')).toHaveTextContent(texts.saveError);
    expect(await checkbox(/Ana Zapata/u)).toBeChecked();
    expect(screen.getByRole('button', { name: texts.save })).toBeEnabled();
  });

  it('reloads the panel and says why when the day no longer admits a list', async () => {
    const user = userEvent.setup();
    save.mockResolvedValue({ status: 'notOpen' });
    renderPage();
    await user.click(await checkbox(/Ana Zapata/u));
    getPanel.mockResolvedValue({
      status: 'loaded',
      attendance: attendanceOf({ status: 'CLOSED', students: [], addableStudents: [] }),
    });

    await user.click(screen.getByRole('button', { name: texts.save }));

    expect(await screen.findByRole('alert')).toHaveTextContent(texts.notOpenError);
    expect(await screen.findByTestId('dining-attendance-closed')).toHaveTextContent(
      'No se puede pasar lista: es un día sin comedor.',
    );
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  });

  it('reloads the panel with the current students when the server rejects some', async () => {
    const user = userEvent.setup();
    save.mockResolvedValue({
      status: 'validationError',
      details: [{ field: 'changes[0].studentId', code: 'NOT_FOUND' }],
    });
    renderPage();
    await user.click(await checkbox(/Ana Zapata/u));

    await user.click(screen.getByRole('button', { name: texts.save }));

    expect(await screen.findByRole('alert')).toHaveTextContent(texts.rejected);
    await waitFor(() => {
      expect(getPanel).toHaveBeenCalledTimes(2);
    });
  });

  describe('students without dining', () => {
    it('adds a student of the class marked, saves them and can remove them before saving', async () => {
      const user = userEvent.setup();
      renderPage();
      await checkbox(/Luis Abad/u);

      await user.selectOptions(screen.getByRole('combobox', { name: texts.addLabel }), PABLO_ID);
      await user.click(screen.getByRole('button', { name: texts.addSubmit }));

      const pablo = (await checkbox(/Pablo Mora/u)).closest('li') as HTMLElement;
      expect(within(pablo).getByText(texts.added)).toBeInTheDocument();
      // Su tipo de comida aparece nada más añadirlo, sin esperar al guardado.
      expect(within(pablo).getByText(VEGETARIAN.name)).toBeInTheDocument();
      expect(await checkbox(/Pablo Mora/u)).toHaveAccessibleDescription(VEGETARIAN.name);
      expect(await checkbox(/Pablo Mora/u)).toBeChecked();
      expect(screen.queryByRole('combobox', { name: texts.addLabel })).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Quitar a Pablo Mora de la lista' }));
      expect(screen.queryByRole('checkbox', { name: /Pablo Mora/u })).not.toBeInTheDocument();
      expect(screen.getByRole('combobox', { name: texts.addLabel })).toBeInTheDocument();
      // Añadido y quitado antes de guardar: nada que enviar.
      expect(screen.getByRole('button', { name: texts.save })).toBeEnabled();
    });

    it('sends the addition with its mark and, for a saved added student, the removal', async () => {
      const user = userEvent.setup();
      save.mockResolvedValue({ status: 'unavailable' });
      const saved = attendanceOf({
        listSaved: true,
        savedAt: '2026-11-10T09:12:00.000Z',
        students: [
          ...attendanceOf().students,
          {
            id: PABLO_ID,
            firstName: 'Pablo',
            lastName: 'Mora',
            mealType: VEGETARIAN,
            attended: true,
            added: true,
          },
        ],
        addableStudents: [],
      });
      getPanel.mockResolvedValue({ status: 'loaded', attendance: saved });
      renderPage();
      await checkbox(/Pablo Mora/u);

      await user.click(screen.getByRole('button', { name: 'Quitar a Pablo Mora de la lista' }));
      await user.click(screen.getByRole('button', { name: texts.save }));

      expect(save).toHaveBeenCalledWith(expect.any(Function), CLASS_A_ID, TODAY, {
        changes: [],
        removals: [PABLO_ID],
      });
    });
  });

  describe('the meal type of an added student (US-COMEDOR-19)', () => {
    /** El tipo predeterminado del colegio y otros, con los ids de `VEGETARIAN` y `GLUTEN_FREE` del panel. */
    const catalog = (defaultId?: string): MealType[] =>
      [
        { ...VEGETARIAN, color: 'blue' as const },
        { ...GLUTEN_FREE, color: 'orange' as const },
      ].map((type) => ({
        ...type,
        isDefault: type.id === defaultId,
        createdAt: '2026-12-19T09:30:00.000Z',
      }));

    /** Panel con Pablo (`VEGETARIAN`) por añadir y, si se indica, otro alumno sin tipo. */
    function panelWith(addable: { id: string; mealType: typeof VEGETARIAN | null }[]) {
      return attendanceOf({
        addableStudents: addable.map(({ id, mealType }) => ({
          id,
          firstName: id === PABLO_ID ? 'Pablo' : 'Elena',
          lastName: id === PABLO_ID ? 'Mora' : 'Sanz',
          mealType,
        })),
      });
    }

    const ELENA_ID = '0192f5a0-0000-7000-8000-0000000000a9';

    async function addStudent(user: ReturnType<typeof userEvent.setup>, id: string) {
      await user.selectOptions(screen.getByRole('combobox', { name: texts.addLabel }), id);
      await user.click(screen.getByRole('button', { name: texts.addSubmit }));
    }

    it('does not ask for the meal types until a student is added, and asks once', async () => {
      listMealTypes.mockResolvedValue({ status: 'loaded', mealTypes: catalog() });
      const user = userEvent.setup();
      renderPage();
      await checkbox(/Luis Abad/u);
      expect(listMealTypes).not.toHaveBeenCalled();

      await addStudent(user, PABLO_ID);
      await user.click(screen.getByRole('button', { name: 'Quitar a Pablo Mora de la lista' }));
      await addStudent(user, PABLO_ID);

      await waitFor(() => {
        expect(listMealTypes).toHaveBeenCalledOnce();
      });
    });

    it('asks whether to change the default type of the student, in their row', async () => {
      listMealTypes.mockResolvedValue({ status: 'loaded', mealTypes: catalog(VEGETARIAN.id) });
      const user = userEvent.setup();
      renderPage();
      await checkbox(/Luis Abad/u);

      await addStudent(user, PABLO_ID);

      const pablo = (await checkbox(/Pablo Mora/u)).closest('li') as HTMLElement;
      expect(await within(pablo).findByRole('status')).toHaveTextContent(
        'Pablo Mora tiene el tipo predeterminado «Vegetariana». ¿Quieres cambiarlo?',
      );
      expect(
        within(pablo).getByText(VEGETARIAN.name, { selector: 'span.cs-meal-type-chip' }),
      ).toBeVisible();
      expect(within(pablo).getByText(texts.added)).toBeVisible();
    });

    it('keeps the type on «Mantener»: the question goes away and nothing is sent about it', async () => {
      listMealTypes.mockResolvedValue({ status: 'loaded', mealTypes: catalog(VEGETARIAN.id) });
      save.mockResolvedValue({ status: 'unavailable' });
      const user = userEvent.setup();
      renderPage();
      await checkbox(/Luis Abad/u);
      await addStudent(user, PABLO_ID);

      await user.click(
        await screen.findByRole('button', { name: 'Mantener el tipo de comida de Pablo Mora' }),
      );
      await user.click(screen.getByRole('button', { name: texts.save }));

      expect(screen.queryByText(/tiene el tipo predeterminado/u)).not.toBeInTheDocument();
      expect(save).toHaveBeenCalledWith(expect.any(Function), CLASS_A_ID, TODAY, {
        changes: [{ studentId: PABLO_ID, attended: true }],
        removals: [],
      });
    });

    it('offers the select on «Cambiar», changes the chip and sends the new type', async () => {
      listMealTypes.mockResolvedValue({ status: 'loaded', mealTypes: catalog(VEGETARIAN.id) });
      save.mockResolvedValue({ status: 'unavailable' });
      const user = userEvent.setup();
      renderPage();
      await checkbox(/Luis Abad/u);
      await addStudent(user, PABLO_ID);

      await user.click(
        await screen.findByRole('button', { name: 'Cambiar el tipo de comida de Pablo Mora' }),
      );
      const select = screen.getByRole('combobox', { name: 'Tipo de comida de Pablo Mora' });
      expect(select).toHaveValue(VEGETARIAN.id);
      expect(
        within(select).queryByRole('option', { name: es.dining.attendance.panel.mealType.none }),
      ).toBeNull();
      await user.selectOptions(select, GLUTEN_FREE.id);

      const pablo = (await checkbox(/Pablo Mora/u)).closest('li') as HTMLElement;
      expect(
        within(pablo).getByText(GLUTEN_FREE.name, { selector: 'span.cs-meal-type-chip' }),
      ).toBeVisible();
      await user.click(screen.getByRole('button', { name: texts.save }));
      expect(save).toHaveBeenCalledWith(expect.any(Function), CLASS_A_ID, TODAY, {
        changes: [{ studentId: PABLO_ID, attended: true, mealTypeId: GLUTEN_FREE.id }],
        removals: [],
      });
    });

    it('does not block saving when the question is not answered, and sends no type', async () => {
      listMealTypes.mockResolvedValue({ status: 'loaded', mealTypes: catalog(VEGETARIAN.id) });
      save.mockResolvedValue({ status: 'unavailable' });
      const user = userEvent.setup();
      renderPage();
      await checkbox(/Luis Abad/u);
      await addStudent(user, PABLO_ID);
      await screen.findByText(/tiene el tipo predeterminado/u);

      await user.click(screen.getByRole('button', { name: texts.save }));

      expect(save).toHaveBeenCalledWith(expect.any(Function), CLASS_A_ID, TODAY, {
        changes: [{ studentId: PABLO_ID, attended: true }],
        removals: [],
      });
    });

    it('does not ask when the student has another type, nor when the school has no default', async () => {
      listMealTypes.mockResolvedValue({ status: 'loaded', mealTypes: catalog(GLUTEN_FREE.id) });
      const user = userEvent.setup();
      renderPage();
      await checkbox(/Luis Abad/u);

      await addStudent(user, PABLO_ID);

      await waitFor(() => {
        expect(listMealTypes).toHaveBeenCalledOnce();
      });
      expect(screen.queryByText(/tiene el tipo predeterminado/u)).not.toBeInTheDocument();
      expect(screen.queryByRole('combobox', { name: 'Tipo de comida de Pablo Mora' })).toBeNull();
    });

    it('offers the select with the default chosen to a student without a type, and it is optional', async () => {
      getPanel.mockResolvedValue({
        status: 'loaded',
        attendance: panelWith([{ id: ELENA_ID, mealType: null }]),
      });
      listMealTypes.mockResolvedValue({ status: 'loaded', mealTypes: catalog(VEGETARIAN.id) });
      save.mockResolvedValue({ status: 'unavailable' });
      const user = userEvent.setup();
      renderPage();
      await checkbox(/Luis Abad/u);

      await addStudent(user, ELENA_ID);

      const select = await screen.findByRole('combobox', { name: 'Tipo de comida de Elena Sanz' });
      expect(select).toHaveValue(VEGETARIAN.id);
      const elena = (await checkbox(/Elena Sanz/u)).closest('li') as HTMLElement;
      expect(
        within(elena).getByText(VEGETARIAN.name, { selector: 'span.cs-meal-type-chip' }),
      ).toBeVisible();
      await user.click(screen.getByRole('button', { name: texts.save }));
      expect(save).toHaveBeenCalledWith(expect.any(Function), CLASS_A_ID, TODAY, {
        changes: [{ studentId: ELENA_ID, attended: true, mealTypeId: VEGETARIAN.id }],
        removals: [],
      });

      await user.selectOptions(select, '');
      expect(
        within(elena).queryByText(VEGETARIAN.name, { selector: 'span.cs-meal-type-chip' }),
      ).toBeNull();
      await user.click(screen.getByRole('button', { name: texts.save }));
      expect(save).toHaveBeenLastCalledWith(expect.any(Function), CLASS_A_ID, TODAY, {
        changes: [{ studentId: ELENA_ID, attended: true }],
        removals: [],
      });
    });

    it('discards the choice when the student is removed before saving', async () => {
      listMealTypes.mockResolvedValue({ status: 'loaded', mealTypes: catalog(VEGETARIAN.id) });
      save.mockResolvedValue({ status: 'unavailable' });
      const user = userEvent.setup();
      renderPage();
      await checkbox(/Luis Abad/u);
      await addStudent(user, PABLO_ID);
      await user.click(
        await screen.findByRole('button', { name: 'Cambiar el tipo de comida de Pablo Mora' }),
      );
      await user.selectOptions(
        screen.getByRole('combobox', { name: 'Tipo de comida de Pablo Mora' }),
        GLUTEN_FREE.id,
      );

      await user.click(screen.getByRole('button', { name: 'Quitar a Pablo Mora de la lista' }));
      await addStudent(user, PABLO_ID);

      expect(await screen.findByText(/tiene el tipo predeterminado/u)).toBeVisible();
      await user.click(screen.getByRole('button', { name: texts.save }));
      expect(save).toHaveBeenLastCalledWith(expect.any(Function), CLASS_A_ID, TODAY, {
        changes: [{ studentId: PABLO_ID, attended: true }],
        removals: [],
      });
    });

    it('does not ask again once the list is saved', async () => {
      listMealTypes.mockResolvedValue({ status: 'loaded', mealTypes: catalog(VEGETARIAN.id) });
      const user = userEvent.setup();
      save.mockResolvedValue({
        status: 'saved',
        attendance: attendanceOf({
          listSaved: true,
          savedAt: '2026-11-10T09:12:00.000Z',
          students: [
            ...attendanceOf().students,
            {
              id: PABLO_ID,
              firstName: 'Pablo',
              lastName: 'Mora',
              mealType: VEGETARIAN,
              attended: true,
              added: true,
            },
          ],
          addableStudents: [],
        }),
      });
      renderPage();
      await checkbox(/Luis Abad/u);
      await addStudent(user, PABLO_ID);
      await screen.findByText(/tiene el tipo predeterminado/u);

      await user.click(screen.getByRole('button', { name: texts.save }));

      await screen.findByText(texts.savedNotice);
      expect(screen.queryByText(/tiene el tipo predeterminado/u)).not.toBeInTheDocument();
    });

    it('shows a retry in the row when the meal types cannot be loaded, and the student stays added', async () => {
      listMealTypes.mockResolvedValueOnce({ status: 'unavailable' });
      const user = userEvent.setup();
      renderPage();
      await checkbox(/Luis Abad/u);

      await addStudent(user, PABLO_ID);

      const pablo = (await checkbox(/Pablo Mora/u)).closest('li') as HTMLElement;
      expect(await within(pablo).findByRole('alert')).toHaveTextContent(
        es.dining.attendance.panel.mealType.loadError,
      );
      expect(
        within(pablo).getByText(VEGETARIAN.name, { selector: 'span.cs-meal-type-chip' }),
      ).toBeVisible();
      listMealTypes.mockResolvedValue({ status: 'loaded', mealTypes: catalog(VEGETARIAN.id) });
      await user.click(
        within(pablo).getByRole('button', { name: es.dining.attendance.panel.mealType.retry }),
      );
      expect(await within(pablo).findByRole('status')).toHaveTextContent(
        /tiene el tipo predeterminado/u,
      );
    });

    it('has no accessibility violations with the question and with the select', async () => {
      listMealTypes.mockResolvedValue({ status: 'loaded', mealTypes: catalog(VEGETARIAN.id) });
      const user = userEvent.setup();
      const { container } = renderPage();
      await checkbox(/Luis Abad/u);
      await addStudent(user, PABLO_ID);
      await screen.findByText(/tiene el tipo predeterminado/u);
      expect(await wcagViolations(container)).toEqual([]);

      await user.click(
        screen.getByRole('button', { name: 'Cambiar el tipo de comida de Pablo Mora' }),
      );

      expect(await wcagViolations(container)).toEqual([]);
    });
  });

  it('says why attendance cannot be taken and shows no list when the day is not open', async () => {
    getPanel.mockResolvedValue({
      status: 'loaded',
      attendance: attendanceOf({ status: 'WEEKEND', students: [], addableStudents: [] }),
    });
    renderPage();

    expect(await screen.findByTestId('dining-attendance-closed')).toHaveTextContent(
      'No se puede pasar lista: es fin de semana.',
    );
    expect(screen.queryByRole('button', { name: texts.save })).not.toBeInTheDocument();
  });

  it('says the class has no students with dining and still lets the list be saved', async () => {
    getPanel.mockResolvedValue({
      status: 'loaded',
      attendance: attendanceOf({ students: [], addableStudents: [] }),
    });
    renderPage();

    expect(await screen.findByText(texts.empty)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: texts.save })).toBeEnabled();
  });

  it('says the class does not exist', async () => {
    getPanel.mockResolvedValue({ status: 'notFound' });
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent(texts.notFound);
  });

  it('tells a member who asks for another day that only today is allowed', async () => {
    getPanel.mockResolvedValue({ status: 'forbidden' });
    renderPage(`/comedor/asistencia/${CLASS_A_ID}?fecha=2026-11-03`);

    expect(await screen.findByRole('alert')).toHaveTextContent(texts.forbidden);
    expect(getPanel).toHaveBeenCalledWith(expect.any(Function), CLASS_A_ID, '2026-11-03');
    expect(screen.queryByLabelText(texts.dayLabel)).not.toBeInTheDocument();
  });

  it('lets an administrator pick a day up to today and loads it', async () => {
    signInAs('ADMIN');
    renderPage();
    const day = await screen.findByLabelText(texts.dayLabel);
    expect(day).toHaveAttribute('max', TODAY);
    expect(day).toHaveValue(TODAY);

    getPanel.mockResolvedValue({
      status: 'loaded',
      attendance: attendanceOf({ date: '2026-11-03' }),
    });
    fireEvent.change(day, { target: { value: '2026-11-03' } });

    await waitFor(() => {
      expect(getPanel).toHaveBeenLastCalledWith(expect.any(Function), CLASS_A_ID, '2026-11-03');
    });
    expect(await screen.findByLabelText(texts.dayLabel)).toHaveValue('2026-11-03');
  });

  it('ignores a date in the address that is not a real date', async () => {
    renderPage(`/comedor/asistencia/${CLASS_A_ID}?fecha=2026-02-30`);

    await checkbox(/Luis Abad/u);

    expect(getPanel).toHaveBeenCalledWith(expect.any(Function), CLASS_A_ID, TODAY);
  });

  it('offers to retry when the panel cannot be loaded', async () => {
    const user = userEvent.setup();
    getPanel.mockResolvedValueOnce({ status: 'unavailable' });
    renderPage();

    expect(await screen.findByRole('alert')).toHaveTextContent(texts.loadError);
    await user.click(screen.getByRole('button', { name: texts.retry }));

    expect(await checkbox(/Luis Abad/u)).toBeInTheDocument();
    expect(getPanel).toHaveBeenCalledTimes(2);
  });

  it('asks before leaving with unsaved changes and not after saving', async () => {
    const user = userEvent.setup();
    const { router } = renderPage();
    await user.click(await checkbox(/Ana Zapata/u));

    await user.click(screen.getByRole('link', { name: texts.backToDining }));

    const dialog = await screen.findByRole('dialog', { name: es.dining.attendance.unsaved.title });
    expect(router.state.location.pathname).toBe(`/comedor/asistencia/${CLASS_A_ID}`);
    await user.click(
      within(dialog).getByRole('button', { name: es.dining.attendance.unsaved.stay }),
    );
    expect(await checkbox(/Ana Zapata/u)).toBeChecked();

    save.mockResolvedValue({
      status: 'saved',
      attendance: attendanceOf({ listSaved: true, savedAt: '2026-11-10T09:12:00.000Z' }),
    });
    await user.click(screen.getByRole('button', { name: texts.save }));
    await screen.findByText(texts.savedNotice);
    await user.click(screen.getByRole('link', { name: texts.backToDining }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/comedor');
    });
  });

  it('shows the texts in English', async () => {
    await i18n.changeLanguage('en');
    renderPage();

    expect(await screen.findByRole('button', { name: 'Mark everyone' })).toBeInTheDocument();
    expect(screen.queryByText('Scholarship')).not.toBeInTheDocument();
  });

  it('has no accessibility violations, with and without the list', async () => {
    signInAs('ADMIN');
    const { container } = renderPage();
    await checkbox(/Luis Abad/u);
    expect(await wcagViolations(container)).toEqual([]);
  });

  it('has no accessibility violations when the day is closed', async () => {
    getPanel.mockResolvedValue({
      status: 'loaded',
      attendance: attendanceOf({ status: 'CLOSED', students: [], addableStudents: [] }),
    });
    const { container } = renderPage();
    await screen.findByTestId('dining-attendance-closed');
    expect(await wcagViolations(container)).toEqual([]);
  });
});
