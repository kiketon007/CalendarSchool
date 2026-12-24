import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import es from '../i18n/es.json';
import '../i18n/i18n';
import type { MealTypesState } from '../hooks/useMealTypes';
import type { Course } from '../services/coursesService';
import type { MealType } from '../services/mealTypesService';
import type { StudentFormValues } from '../validation/studentValidation';
import type { CoursesState } from './ProfessorForm';
import { StudentForm, type StudentSubmitResult } from './StudentForm';

const form = es.students.form;
const COURSE_1 = '0192f5a0-0000-7000-8000-0000000000d1';
const COURSE_2 = '0192f5a0-0000-7000-8000-0000000000d2';
const CLASS_1A = '0192f5a0-0000-7000-8000-0000000000e1';
const CLASS_1B = '0192f5a0-0000-7000-8000-0000000000e2';
const CLASS_2A = '0192f5a0-0000-7000-8000-0000000000e3';
const HALAL = '0192f5a0-0000-7000-8000-0000000000f1';
const SIN_GLUTEN = '0192f5a0-0000-7000-8000-0000000000f2';
const VEGETARIANA = '0192f5a0-0000-7000-8000-0000000000f3';

/** En el orden alfabético del castellano en que los da el servidor. */
const mealTypes: MealType[] = [
  {
    id: HALAL,
    name: 'halal',
    color: 'blue',
    isDefault: false,
    createdAt: '2026-12-19T09:30:00.000Z',
  },
  {
    id: SIN_GLUTEN,
    name: 'Sin gluten',
    color: 'indigo',
    isDefault: false,
    createdAt: '2026-12-19T09:31:00.000Z',
  },
  {
    id: VEGETARIANA,
    name: 'Vegetariana',
    color: 'purple',
    isDefault: false,
    createdAt: '2026-12-19T09:32:00.000Z',
  },
];
const LOADED_MEAL_TYPES: MealTypesState = { status: 'loaded', mealTypes };

const courses: Course[] = [
  {
    id: COURSE_1,
    name: '1º Primaria',
    createdAt: '2026-10-19T09:30:00.000Z',
    studentCount: 0,
    classes: [
      { id: CLASS_1A, name: 'A', tutor: null, studentCount: 0, assignmentCount: 0 },
      { id: CLASS_1B, name: 'B', tutor: null, studentCount: 0, assignmentCount: 0 },
    ],
  },
  {
    id: COURSE_2,
    name: '2º Primaria',
    createdAt: '2026-10-19T09:30:00.000Z',
    studentCount: 0,
    classes: [{ id: CLASS_2A, name: 'A', tutor: null, studentCount: 0, assignmentCount: 0 }],
  },
];

const EMPTY: StudentFormValues = {
  firstName: '',
  lastName: '',
  courseId: '',
  classId: '',
  cafeteria: '',
  scholarship: false,
  mealTypeId: '',
  observations: '',
};

async function wcagViolations(container: HTMLElement): Promise<string[]> {
  const results = await axe.run(container, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return results.violations.map((violation) => `${violation.id}: ${violation.help}`);
}

function tree(options: {
  courses: CoursesState;
  mealTypes: MealTypesState;
  canOpenSettings: boolean;
  onSubmit: (values: StudentFormValues) => Promise<StudentSubmitResult>;
  onRetryCourses?: () => void;
  onRetryMealTypes?: () => void;
  failureMessage?: string;
}) {
  return (
    <MemoryRouter>
      <StudentForm
        initialValues={EMPTY}
        courses={options.courses}
        mealTypes={options.mealTypes}
        canOpenSettings={options.canOpenSettings}
        onSubmit={options.onSubmit}
        {...(options.onRetryMealTypes && { onRetryMealTypes: options.onRetryMealTypes })}
        {...(options.onRetryCourses && { onRetryCourses: options.onRetryCourses })}
        {...(options.failureMessage !== undefined && { failureMessage: options.failureMessage })}
      />
    </MemoryRouter>
  );
}

function renderForm(
  options: {
    courses?: CoursesState;
    mealTypes?: MealTypesState;
    canOpenSettings?: boolean;
    result?: StudentSubmitResult;
    onRetryCourses?: () => void;
    onRetryMealTypes?: () => void;
    failureMessage?: string;
  } = {},
) {
  const onSubmit = vi
    .fn<(values: StudentFormValues) => Promise<StudentSubmitResult>>()
    .mockResolvedValue(options.result ?? { status: 'done' });
  const props = {
    courses: options.courses ?? ({ status: 'loaded', courses } as const),
    mealTypes: options.mealTypes ?? LOADED_MEAL_TYPES,
    canOpenSettings: options.canOpenSettings ?? false,
    onSubmit,
    ...(options.onRetryCourses && { onRetryCourses: options.onRetryCourses }),
    ...(options.onRetryMealTypes && { onRetryMealTypes: options.onRetryMealTypes }),
    ...(options.failureMessage !== undefined && { failureMessage: options.failureMessage }),
  };
  const view = render(tree(props));
  return {
    onSubmit,
    container: view.container,
    rerenderWith: (next: CoursesState) => {
      view.rerender(tree({ ...props, courses: next }));
    },
    rerenderMealTypes: (next: MealTypesState) => {
      view.rerender(tree({ ...props, mealTypes: next }));
    },
  };
}

const firstName = () => screen.getByLabelText(form.firstName);
const lastName = () => screen.getByLabelText(form.lastName);
const course = () => screen.getByLabelText(form.course);
const classSelect = () => screen.getByLabelText(form.class);
const yes = () => screen.getByRole('radio', { name: form.cafeteriaYes });
const no = () => screen.getByRole('radio', { name: form.cafeteriaNo });
const mealType = () => screen.getByLabelText(form.mealType);
const observations = () => screen.getByLabelText(form.observations);
const save = () => screen.getByRole('button', { name: form.save });
const optionTexts = (select: HTMLElement) =>
  within(select)
    .getAllByRole('option')
    .map((option) => option.textContent);

/** Rellena lo mínimo para que el formulario sea válido. */
async function fillValid() {
  await userEvent.type(firstName(), 'Juan');
  await userEvent.type(lastName(), 'García');
  await userEvent.selectOptions(course(), COURSE_1);
  await userEvent.click(no());
}

describe('StudentForm', () => {
  describe('fields', () => {
    it('starts empty, with no answer about the cafeteria, without scholarship and with no meal type', () => {
      renderForm();

      expect(firstName()).toHaveValue('');
      expect(lastName()).toHaveValue('');
      expect(course()).toHaveValue('');
      expect(yes()).not.toBeChecked();
      expect(no()).not.toBeChecked();
      expect(screen.queryByLabelText(form.scholarship)).not.toBeInTheDocument();
      expect(mealType()).toHaveValue('');
      expect(observations()).toHaveValue('');
    });

    it('groups the cafeteria answers in a fieldset named by its legend', () => {
      renderForm();

      expect(screen.getByRole('group', { name: form.cafeteria })).toContainElement(yes());
      expect(screen.getByRole('group', { name: form.cafeteria })).toContainElement(no());
    });

    it('offers the courses in the order received after the "choose" option', () => {
      renderForm();

      expect(optionTexts(course())).toEqual([form.courseChoose, '1º Primaria', '2º Primaria']);
    });
  });

  describe('class according to the course', () => {
    it('is disabled, with a hint, until a course is chosen', () => {
      renderForm();

      expect(classSelect()).toBeDisabled();
      expect(screen.getByText(form.classChooseCourse)).toBeVisible();
    });

    it('offers only the classes of the chosen course, after "No class", and changes with the course', async () => {
      renderForm();

      await userEvent.selectOptions(course(), COURSE_1);
      expect(classSelect()).toBeEnabled();
      expect(optionTexts(classSelect())).toEqual([form.classNone, 'A', 'B']);

      await userEvent.selectOptions(course(), COURSE_2);
      expect(optionTexts(classSelect())).toEqual([form.classNone, 'A']);
    });

    it('goes back to "No class" when the course changes', async () => {
      renderForm();
      await userEvent.selectOptions(course(), COURSE_1);
      await userEvent.selectOptions(classSelect(), CLASS_1B);
      expect(classSelect()).toHaveValue(CLASS_1B);

      await userEvent.selectOptions(course(), COURSE_2);

      expect(classSelect()).toHaveValue('');
    });

    it('is disabled again when the course goes back to none', async () => {
      renderForm();
      await userEvent.selectOptions(course(), COURSE_1);

      await userEvent.selectOptions(course(), '');

      expect(classSelect()).toBeDisabled();
    });
  });

  describe('cafeteria, scholarship and meal type', () => {
    it('shows the scholarship (unchecked) only with "Yes", and the meal type always', async () => {
      renderForm();

      await userEvent.click(yes());

      expect(screen.getByLabelText(form.scholarship)).not.toBeChecked();
      expect(mealType()).toHaveValue('');

      await userEvent.click(no());

      expect(screen.queryByLabelText(form.scholarship)).not.toBeInTheDocument();
      expect(mealType()).toBeInTheDocument();
    });

    it('offers "No meal type" and the meal types in the order received, with the first one chosen', async () => {
      renderForm();
      await userEvent.click(yes());

      expect(optionTexts(mealType())).toEqual([
        form.mealTypeNone,
        'halal',
        'Sin gluten',
        'Vegetariana',
      ]);
      expect(mealType()).toHaveValue('');
    });

    it('sends the scholarship and the meal type with "Yes"', async () => {
      const { onSubmit } = renderForm();
      await userEvent.type(firstName(), 'Juan');
      await userEvent.type(lastName(), 'García');
      await userEvent.selectOptions(course(), COURSE_1);
      await userEvent.selectOptions(classSelect(), CLASS_1A);
      await userEvent.click(yes());
      await userEvent.click(screen.getByLabelText(form.scholarship));
      await userEvent.selectOptions(mealType(), SIN_GLUTEN);
      await userEvent.type(observations(), 'Necesita apoyo');

      await userEvent.click(save());

      expect(onSubmit).toHaveBeenCalledExactlyOnceWith({
        firstName: 'Juan',
        lastName: 'García',
        courseId: COURSE_1,
        classId: CLASS_1A,
        cafeteria: 'yes',
        scholarship: true,
        mealTypeId: SIN_GLUTEN,
        observations: 'Necesita apoyo',
      });
    });

    it('discards the scholarship, but keeps the meal type, when the answer changes to "No"', async () => {
      const { onSubmit } = renderForm();
      await fillValid();
      await userEvent.click(yes());
      await userEvent.click(screen.getByLabelText(form.scholarship));
      await userEvent.selectOptions(mealType(), SIN_GLUTEN);

      await userEvent.click(no());
      await userEvent.click(yes());

      expect(screen.getByLabelText(form.scholarship)).not.toBeChecked();
      expect(mealType()).toHaveValue(SIN_GLUTEN);
      await userEvent.click(no());
      await userEvent.click(save());
      expect(onSubmit).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ cafeteria: 'no', scholarship: false, mealTypeId: SIN_GLUTEN }),
      );
    });
  });

  describe('observations and sensitive data', () => {
    it('counts the characters of the observations', async () => {
      renderForm();

      expect(screen.getByText('0 de 5000 caracteres')).toBeVisible();
      await userEvent.type(observations(), 'Hola');

      expect(screen.getByText('4 de 5000 caracteres')).toBeVisible();
    });

    it('links the sensitive-data help to the observations and, with "Yes", the help of the meal type to its select', async () => {
      renderForm();
      await userEvent.click(yes());

      const help = screen.getByText(form.sensitiveHelp);
      expect(observations().getAttribute('aria-describedby')).toContain(help.id);
      const mealTypeHelp = screen.getByText(form.mealTypeHelp);
      expect(mealType().getAttribute('aria-describedby')).toContain(mealTypeHelp.id);
      expect(mealType()).toHaveAccessibleDescription(form.mealTypeHelp);
    });
  });

  describe('validation', () => {
    it('shows the errors, focuses the first invalid field and sends nothing', async () => {
      const { onSubmit } = renderForm();

      await userEvent.click(save());

      expect(screen.getByText(form.errors.firstName.REQUIRED)).toBeVisible();
      expect(screen.getByText(form.errors.lastName.REQUIRED)).toBeVisible();
      expect(screen.getByText(form.errors.courseId.REQUIRED)).toBeVisible();
      expect(screen.getByText(form.errors.cafeteria.REQUIRED)).toBeVisible();
      expect(firstName()).toHaveFocus();
      expect(firstName()).toHaveAttribute('aria-invalid', 'true');
      expect(firstName().getAttribute('aria-describedby')).toContain('student-firstName-error');
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it('focuses the cafeteria answer when it is the first invalid field', async () => {
      renderForm();
      await userEvent.type(firstName(), 'Juan');
      await userEvent.type(lastName(), 'García');
      await userEvent.selectOptions(course(), COURSE_1);

      await userEvent.click(save());

      expect(yes()).toHaveFocus();
    });

    it('validates a text field when it loses the focus', async () => {
      renderForm();

      await userEvent.type(firstName(), 'Ana<');
      await userEvent.tab();

      expect(screen.getByText(form.errors.firstName.INVALID_CHARACTERS)).toBeVisible();
    });

    it('does not show an error for a field that was not visited yet', async () => {
      renderForm();

      await userEvent.click(firstName());
      await userEvent.tab();

      expect(screen.getByText(form.errors.firstName.REQUIRED)).toBeVisible();
      expect(screen.queryByText(form.errors.lastName.REQUIRED)).not.toBeInTheDocument();
    });

    it('clears the error of a field when it is edited', async () => {
      renderForm();
      await userEvent.click(save());

      await userEvent.type(firstName(), 'Ana');

      expect(screen.queryByText(form.errors.firstName.REQUIRED)).not.toBeInTheDocument();
    });

    it('rejects observations of more than 5000 characters', async () => {
      const { onSubmit } = renderForm();
      await fillValid();
      await userEvent.click(observations());
      await userEvent.paste('a'.repeat(5001));

      await userEvent.click(save());

      expect(
        screen.getByText(form.errors.observations.INVALID_LENGTH.replace('{{max}}', '5000')),
      ).toBeVisible();
      expect(onSubmit).not.toHaveBeenCalled();
    });
  });

  describe('submitting', () => {
    it('sends the cleaned values once and shows "Saving…" with the button disabled while it waits', async () => {
      const onSubmit = vi
        .fn<(values: StudentFormValues) => Promise<StudentSubmitResult>>()
        .mockReturnValue(new Promise(() => undefined));
      render(
        tree({
          courses: { status: 'loaded', courses },
          mealTypes: LOADED_MEAL_TYPES,
          canOpenSettings: false,
          onSubmit,
        }),
      );
      await fillValid();

      await userEvent.dblClick(save());

      expect(onSubmit).toHaveBeenCalledOnce();
      expect(screen.getByRole('button', { name: form.saving })).toBeDisabled();
    });

    it('shows the errors of the server under their fields and focuses the first one', async () => {
      const { onSubmit } = renderForm({
        result: {
          status: 'validationError',
          errors: { lastName: 'INVALID_CHARACTERS', courseId: 'NOT_FOUND' },
        },
      });
      await fillValid();

      await userEvent.click(save());

      expect(onSubmit).toHaveBeenCalledOnce();
      expect(await screen.findByText(form.errors.lastName.INVALID_CHARACTERS)).toBeVisible();
      expect(screen.getByText(form.errors.courseId.NOT_FOUND)).toBeVisible();
      expect(lastName()).toHaveFocus();
    });

    it('shows a general alert and keeps what was typed when saving fails, and allows trying again', async () => {
      const { onSubmit } = renderForm({ result: { status: 'failed' } });
      await fillValid();

      await userEvent.click(save());

      expect(await screen.findByRole('alert')).toHaveTextContent(form.errors.unavailable);
      expect(firstName()).toHaveValue('Juan');
      expect(course()).toHaveValue(COURSE_1);
      await waitFor(() => {
        expect(save()).toBeEnabled();
      });
      await userEvent.click(save());
      expect(onSubmit).toHaveBeenCalledTimes(2);
    });

    it('uses the failure message that the page gives', async () => {
      renderForm({ result: { status: 'failed' }, failureMessage: 'Otro mensaje' });
      await fillValid();

      await userEvent.click(save());

      expect(await screen.findByRole('alert')).toHaveTextContent('Otro mensaje');
    });
  });

  describe('courses', () => {
    it('disables the course, the class and the save button while the courses load', () => {
      renderForm({ courses: { status: 'loading' } });

      expect(screen.getByText(form.coursesLoading)).toBeVisible();
      expect(course()).toBeDisabled();
      expect(classSelect()).toBeDisabled();
      expect(save()).toBeDisabled();
    });

    it('shows an error with "Retry", disables the course and the save button, and retries', async () => {
      const onRetryCourses = vi.fn();
      renderForm({ courses: { status: 'error' }, onRetryCourses });

      expect(screen.getByRole('alert')).toHaveTextContent(form.coursesLoadError);
      expect(course()).toBeDisabled();
      expect(save()).toBeDisabled();
      await userEvent.click(screen.getByRole('button', { name: es.students.retry }));

      expect(onRetryCourses).toHaveBeenCalledOnce();
    });

    it('explains that there are no courses, with a link to create one, and disables saving', () => {
      renderForm({ courses: { status: 'loaded', courses: [] } });

      expect(screen.getByText(form.noCourses)).toBeVisible();
      expect(screen.getByRole('link', { name: form.createCourse })).toHaveAttribute(
        'href',
        '/cursos/nuevo',
      );
      expect(course()).toBeDisabled();
      expect(save()).toBeDisabled();
    });

    it('clears the course and the class when the course that was chosen is no longer offered, keeping the rest', async () => {
      const { rerenderWith } = renderForm();
      await userEvent.type(firstName(), 'Juan');
      await userEvent.selectOptions(course(), COURSE_1);
      await userEvent.selectOptions(classSelect(), CLASS_1A);

      rerenderWith({ status: 'loaded', courses: [courses[1] as Course] });

      expect(course()).toHaveValue('');
      expect(classSelect()).toBeDisabled();
      expect(firstName()).toHaveValue('Juan');
    });

    it('clears only the class when the class that was chosen is no longer offered', async () => {
      const { rerenderWith } = renderForm();
      await userEvent.selectOptions(course(), COURSE_1);
      await userEvent.selectOptions(classSelect(), CLASS_1B);

      rerenderWith({
        status: 'loaded',
        courses: [
          {
            ...(courses[0] as Course),
            classes: [
              { id: CLASS_1A, name: 'A', tutor: null, studentCount: 0, assignmentCount: 0 },
            ],
          },
        ],
      });

      expect(course()).toHaveValue(COURSE_1);
      expect(classSelect()).toHaveValue('');
    });

    it('keeps the "no longer exists" error of the course when it is cleared because it is gone', async () => {
      const { rerenderWith } = renderForm({
        result: { status: 'validationError', errors: { courseId: 'NOT_FOUND' } },
      });
      await fillValid();
      await userEvent.click(save());
      expect(await screen.findByText(form.errors.courseId.NOT_FOUND)).toBeVisible();

      rerenderWith({ status: 'loaded', courses: [courses[1] as Course] });

      expect(screen.getByText(form.errors.courseId.NOT_FOUND)).toBeVisible();
      expect(course()).toHaveValue('');
    });
  });

  describe('meal type select without the catalog, or while it loads', () => {
    it('offers only "No meal type" and explains where to add them, with a link for an administrator', async () => {
      renderForm({ mealTypes: { status: 'loaded', mealTypes: [] }, canOpenSettings: true });
      await userEvent.click(yes());

      expect(optionTexts(mealType())).toEqual([form.mealTypeNone]);
      const link = screen.getByRole('link', { name: 'Configuración' });
      expect(link).toHaveAttribute('href', '/configuracion');
      expect(mealType()).toHaveAccessibleDescription(
        `${form.mealTypeHelp} Los tipos de comida los da de alta un administrador en Configuración.`,
      );
    });

    it('explains the same to a member, without any link', async () => {
      renderForm({ mealTypes: { status: 'loaded', mealTypes: [] }, canOpenSettings: false });
      await userEvent.click(yes());

      expect(screen.getByText(form.mealTypesEmptyMember)).toBeVisible();
      expect(screen.queryByRole('link', { name: 'Configuración' })).not.toBeInTheDocument();
      expect(mealType()).toHaveAccessibleDescription(
        `${form.mealTypeHelp} ${form.mealTypesEmptyMember}`,
      );
    });

    it('disables the select while the meal types load', async () => {
      renderForm({ mealTypes: { status: 'loading' } });
      await userEvent.click(yes());

      expect(mealType()).toBeDisabled();
      expect(optionTexts(mealType())).toEqual([form.mealTypeNone]);
      expect(screen.queryByText(form.mealTypesLoadError)).not.toBeInTheDocument();
    });

    it('shows a notice with a retry and disables the select when they cannot be loaded', async () => {
      const onRetryMealTypes = vi.fn();
      renderForm({ mealTypes: { status: 'error' }, onRetryMealTypes });
      await userEvent.click(yes());

      expect(screen.getByRole('alert')).toHaveTextContent(form.mealTypesLoadError);
      expect(mealType()).toBeDisabled();
      await userEvent.click(screen.getByRole('button', { name: form.mealTypesRetry }));
      expect(onRetryMealTypes).toHaveBeenCalledOnce();
    });

    it('lets the form be used and saved while the meal types cannot be loaded', async () => {
      const { onSubmit } = renderForm({ mealTypes: { status: 'error' } });
      await fillValid();

      await userEvent.click(save());

      expect(onSubmit).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ cafeteria: 'no', scholarship: false, mealTypeId: '' }),
      );
    });

    it('enables the select when the retry brings the meal types', async () => {
      const view = renderForm({ mealTypes: { status: 'error' } });
      await userEvent.click(yes());

      view.rerenderMealTypes(LOADED_MEAL_TYPES);

      expect(mealType()).toBeEnabled();
      expect(screen.queryByText(form.mealTypesLoadError)).not.toBeInTheDocument();
      expect(optionTexts(mealType())).toContain('Vegetariana');
    });
  });

  it('has no accessibility violations empty, with errors, with "Yes" and loading', async () => {
    const empty = renderForm();
    expect(await wcagViolations(empty.container)).toEqual([]);
    await userEvent.click(save());
    expect(await wcagViolations(empty.container)).toEqual([]);
    await userEvent.click(yes());
    expect(await wcagViolations(empty.container)).toEqual([]);
    empty.rerenderWith({ status: 'loading' });
    expect(await wcagViolations(empty.container)).toEqual([]);
    empty.rerenderWith({ status: 'error' });
    expect(await wcagViolations(empty.container)).toEqual([]);
    empty.rerenderMealTypes({ status: 'error' });
    expect(await wcagViolations(empty.container)).toEqual([]);
    empty.rerenderMealTypes({ status: 'loaded', mealTypes: [] });
    expect(await wcagViolations(empty.container)).toEqual([]);
  });
});

describe('StudentForm: the meal type of any student (US-CONFIG-MEALS_d, _e and _f)', () => {
  const withDefault = (id: string): MealTypesState => ({
    status: 'loaded',
    mealTypes: mealTypes.map((mealType) => ({ ...mealType, isDefault: mealType.id === id })),
  });
  const errorText = form.errors.mealTypeId.REQUIRED;

  it('shows the select before answering the cafeteria and with «No», in both cases', async () => {
    renderForm();

    expect(mealType()).toBeEnabled();
    await userEvent.click(no());
    expect(mealType()).toBeEnabled();
    expect(optionTexts(mealType())).toEqual([
      form.mealTypeNone,
      'halal',
      'Sin gluten',
      'Vegetariana',
    ]);
  });

  it('keeps the chosen meal type when the answer changes to «No» and sends it', async () => {
    const { onSubmit } = renderForm();
    await fillValid();
    await userEvent.click(yes());
    await userEvent.selectOptions(mealType(), SIN_GLUTEN);

    await userEvent.click(no());

    expect(mealType()).toHaveValue(SIN_GLUTEN);
    await userEvent.click(save());
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ cafeteria: 'no', mealTypeId: SIN_GLUTEN }),
    );
  });

  it('accepts «Sin tipo de comida» without cafeteria', async () => {
    const { onSubmit } = renderForm();
    await fillValid();

    await userEvent.click(save());

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ cafeteria: 'no', mealTypeId: '' }),
    );
  });

  it('requires it with «Sí»: error under the field, focus on it and nothing is sent', async () => {
    const { onSubmit } = renderForm();
    await fillValid();
    await userEvent.click(yes());

    await userEvent.click(save());

    expect(onSubmit).not.toHaveBeenCalled();
    expect(mealType()).toHaveAttribute('aria-invalid', 'true');
    expect(mealType()).toHaveAccessibleDescription(new RegExp(errorText, 'u'));
    expect(screen.getByText(errorText)).toBeVisible();
    expect(mealType()).toHaveFocus();
  });

  it('shows the error when leaving the field empty with «Sí», and clears it when one is chosen', async () => {
    renderForm();
    await userEvent.click(yes());

    await userEvent.click(mealType());
    await userEvent.tab();
    expect(screen.getByText(errorText)).toBeVisible();

    await userEvent.selectOptions(mealType(), SIN_GLUTEN);
    expect(screen.queryByText(errorText)).not.toBeInTheDocument();
  });

  describe('the default meal type of the school', () => {
    it('is chosen when the answer changes to «Sí», and can be changed before saving', async () => {
      const { onSubmit } = renderForm({ mealTypes: withDefault(HALAL) });
      await fillValid();

      await userEvent.click(yes());

      expect(mealType()).toHaveValue(HALAL);
      await userEvent.selectOptions(mealType(), VEGETARIANA);
      await userEvent.click(save());
      expect(onSubmit).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ cafeteria: 'yes', mealTypeId: VEGETARIANA }),
      );
    });

    it('does not replace a meal type already chosen with «No»', async () => {
      renderForm({ mealTypes: withDefault(HALAL) });
      await userEvent.click(no());
      await userEvent.selectOptions(mealType(), SIN_GLUTEN);

      await userEvent.click(yes());

      expect(mealType()).toHaveValue(SIN_GLUTEN);
    });

    it('is not proposed again once the person chose «Sin tipo de comida»', async () => {
      renderForm({ mealTypes: withDefault(HALAL) });
      await userEvent.click(yes());
      await userEvent.selectOptions(mealType(), '');

      await userEvent.click(no());
      await userEvent.click(yes());

      expect(mealType()).toHaveValue(HALAL);
    });

    it('is not proposed without a default meal type', async () => {
      renderForm();

      await userEvent.click(yes());

      expect(mealType()).toHaveValue('');
    });

    it('is applied when the meal types arrive after choosing «Sí»', async () => {
      const view = renderForm({ mealTypes: { status: 'loading' } });
      await userEvent.click(yes());
      expect(mealType()).toBeDisabled();

      view.rerenderMealTypes(withDefault(SIN_GLUTEN));

      expect(mealType()).toHaveValue(SIN_GLUTEN);
    });

    it('is not applied when the answer went back to «No» before they arrived', async () => {
      const view = renderForm({ mealTypes: { status: 'loading' } });
      await userEvent.click(yes());
      await userEvent.click(no());

      view.rerenderMealTypes(withDefault(SIN_GLUTEN));

      expect(mealType()).toHaveValue('');
    });
  });

  it('cannot save a student with cafeteria when the school has no meal types', async () => {
    const { onSubmit } = renderForm({ mealTypes: { status: 'loaded', mealTypes: [] } });
    await fillValid();
    await userEvent.click(yes());

    await userEvent.click(save());

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText(errorText)).toBeVisible();
    expect(screen.getByText(form.mealTypesEmptyMember)).toBeVisible();
  });

  it('shows the error next to the load warning when the meal types failed and none was chosen', async () => {
    const { onSubmit } = renderForm({ mealTypes: { status: 'error' } });
    await fillValid();
    await userEvent.click(yes());

    await userEvent.click(save());

    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText(errorText)).toBeVisible();
    expect(screen.getByText(form.mealTypesLoadError)).toBeVisible();
  });

  it('has no accessibility violations with «No», with the error and with a default', async () => {
    const view = renderForm({ mealTypes: withDefault(HALAL) });
    await userEvent.click(no());
    expect(await wcagViolations(view.container)).toEqual([]);
    await userEvent.click(yes());
    await userEvent.selectOptions(mealType(), '');
    await userEvent.click(save());
    expect(await wcagViolations(view.container)).toEqual([]);
  });
});

describe('StudentForm editing', () => {
  const LOADED: StudentFormValues = {
    firstName: 'Juan',
    lastName: 'García',
    courseId: COURSE_1,
    classId: CLASS_1A,
    cafeteria: 'yes',
    scholarship: true,
    mealTypeId: VEGETARIANA,
    observations: 'Necesita apoyo',
  };

  function renderEditing(
    options: {
      initialValues?: StudentFormValues;
      courseMissingNotice?: boolean;
      cancelTo?: string;
      requireChanges?: boolean;
      result?: StudentSubmitResult;
      mealTypes?: MealTypesState;
      currentMealType?: { id: string; name: string } | null;
    } = {},
  ) {
    const onSubmit = vi
      .fn<(values: StudentFormValues) => Promise<StudentSubmitResult>>()
      .mockResolvedValue(options.result ?? { status: 'done' });
    const view = render(
      <MemoryRouter>
        <StudentForm
          initialValues={options.initialValues ?? LOADED}
          courses={{ status: 'loaded', courses }}
          mealTypes={options.mealTypes ?? LOADED_MEAL_TYPES}
          canOpenSettings={false}
          currentMealType={
            options.currentMealType === undefined
              ? { id: VEGETARIANA, name: 'Vegetariana' }
              : options.currentMealType
          }
          onSubmit={onSubmit}
          {...(options.requireChanges !== false && { requireChanges: true })}
          {...(options.courseMissingNotice && { courseMissingNotice: true })}
          {...(options.cancelTo !== undefined && { cancelTo: options.cancelTo })}
        />
      </MemoryRouter>,
    );
    return { onSubmit, container: view.container };
  }

  describe('a student who left the dining service keeps the scholarship and the meal type', () => {
    const WITHOUT_DINING: StudentFormValues = { ...LOADED, cafeteria: 'no' };

    it('hides the scholarship, shows the meal type and brings the scholarship back with «Sí»', async () => {
      renderEditing({ initialValues: WITHOUT_DINING });

      expect(no()).toBeChecked();
      expect(screen.queryByLabelText(form.scholarship)).not.toBeInTheDocument();
      expect(mealType()).toHaveValue(VEGETARIANA);
      await userEvent.click(yes());

      expect(screen.getByLabelText(form.scholarship)).toBeChecked();
      expect(mealType()).toHaveValue(VEGETARIANA);
    });

    it('sends the meal type but not the scholarship while the answer stays «No»', async () => {
      const { onSubmit } = renderEditing({ initialValues: WITHOUT_DINING });

      await userEvent.type(firstName(), 'ito');
      await userEvent.click(save());

      expect(onSubmit).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          cafeteria: 'no',
          firstName: 'Juanito',
          mealTypeId: VEGETARIANA,
        }),
      );
    });

    it('proposes the default only to a student without meal type who goes to the dining service', async () => {
      const defaultType: MealTypesState = {
        status: 'loaded',
        mealTypes: mealTypes.map((type) => ({ ...type, isDefault: type.id === HALAL })),
      };
      const { onSubmit } = renderEditing({
        initialValues: { ...WITHOUT_DINING, mealTypeId: '' },
        mealTypes: defaultType,
        currentMealType: null,
      });
      expect(mealType()).toHaveValue('');

      await userEvent.click(yes());

      expect(mealType()).toHaveValue(HALAL);
      await userEvent.click(save());
      expect(onSubmit).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ cafeteria: 'yes', mealTypeId: HALAL }),
      );
    });
  });

  describe('a student with cafeteria and without meal type from before US-CONFIG-MEALS_f', () => {
    const LEGACY: StudentFormValues = { ...LOADED, mealTypeId: '' };
    const defaultType: MealTypesState = {
      status: 'loaded',
      mealTypes: mealTypes.map((type) => ({ ...type, isDefault: type.id === HALAL })),
    };

    it('opens as it was, without proposing the default and with Save disabled', () => {
      renderEditing({ initialValues: LEGACY, mealTypes: defaultType, currentMealType: null });

      expect(mealType()).toHaveValue('');
      expect(save()).toBeDisabled();
    });

    it('asks to choose a meal type when saving after another change, and saves with one', async () => {
      const { onSubmit } = renderEditing({
        initialValues: LEGACY,
        mealTypes: defaultType,
        currentMealType: null,
      });
      await userEvent.type(firstName(), 'ito');

      await userEvent.click(save());

      expect(onSubmit).not.toHaveBeenCalled();
      expect(screen.getByText(form.errors.mealTypeId.REQUIRED)).toBeVisible();
      expect(mealType()).toHaveFocus();
      await userEvent.selectOptions(mealType(), SIN_GLUTEN);
      await userEvent.click(save());
      expect(onSubmit).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ firstName: 'Juanito', mealTypeId: SIN_GLUTEN }),
      );
    });
  });

  describe('requireChanges', () => {
    it('starts with the values it receives and Save disabled', () => {
      renderEditing();

      expect(firstName()).toHaveValue('Juan');
      expect(lastName()).toHaveValue('García');
      expect(course()).toHaveValue(COURSE_1);
      expect(classSelect()).toHaveValue(CLASS_1A);
      expect(yes()).toBeChecked();
      expect(screen.getByLabelText(form.scholarship)).toBeChecked();
      expect(mealType()).toHaveValue(VEGETARIANA);
      expect(observations()).toHaveValue('Necesita apoyo');
      expect(save()).toBeDisabled();
    });

    it('enables Save with a real change and disables it again when the change is undone', async () => {
      renderEditing();

      await userEvent.type(firstName(), 'ito');
      expect(save()).toBeEnabled();
      await userEvent.clear(firstName());
      await userEvent.type(firstName(), 'Juan');

      expect(save()).toBeDisabled();
    });

    it.each([
      ['an extra space in the name', async () => userEvent.type(firstName(), '  ')],
      ['a blank line after the observations', async () => userEvent.type(observations(), '  ')],
    ])('keeps Save disabled with %s', async (_name, change) => {
      renderEditing();

      await change();

      expect(save()).toBeDisabled();
    });

    it('enables Save when the meal type changes or is removed, and disables it when it is undone', async () => {
      renderEditing();

      await userEvent.selectOptions(mealType(), SIN_GLUTEN);
      expect(save()).toBeEnabled();
      await userEvent.selectOptions(mealType(), '');
      expect(save()).toBeEnabled();
      await userEvent.selectOptions(mealType(), VEGETARIANA);
      expect(save()).toBeDisabled();
    });

    it('sends the new meal type, and an empty one only without cafeteria', async () => {
      const { onSubmit } = renderEditing();

      await userEvent.selectOptions(mealType(), SIN_GLUTEN);
      await userEvent.click(save());
      await userEvent.selectOptions(mealType(), '');
      await userEvent.click(save());
      expect(onSubmit).toHaveBeenCalledOnce();
      await userEvent.click(no());
      await userEvent.click(save());

      expect(onSubmit).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ mealTypeId: SIN_GLUTEN }),
      );
      expect(onSubmit).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ cafeteria: 'no', mealTypeId: '' }),
      );
    });

    it('enables Save when the class, the scholarship or the cafeteria change', async () => {
      renderEditing();

      await userEvent.selectOptions(classSelect(), CLASS_1B);
      expect(save()).toBeEnabled();
      await userEvent.selectOptions(classSelect(), CLASS_1A);
      expect(save()).toBeDisabled();
      await userEvent.click(screen.getByLabelText(form.scholarship));
      expect(save()).toBeEnabled();
      await userEvent.click(screen.getByLabelText(form.scholarship));
      expect(save()).toBeDisabled();
      await userEvent.click(no());
      expect(save()).toBeEnabled();
    });

    it('enables Save when the course changes and the class goes back to none', async () => {
      renderEditing();

      await userEvent.selectOptions(course(), COURSE_2);

      expect(classSelect()).toHaveValue('');
      expect(save()).toBeEnabled();
    });

    it('sends the values to save once there is a change', async () => {
      const { onSubmit } = renderEditing();
      await userEvent.type(firstName(), 'ito');

      await userEvent.click(save());

      expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ ...LOADED, firstName: 'Juanito' });
    });

    it('leaves Save enabled from the start without requireChanges', () => {
      renderEditing({ requireChanges: false });

      expect(save()).toBeEnabled();
    });
  });

  describe('the meal type of the student when the catalog cannot give it', () => {
    it('keeps the current one chosen, disabled, and sends it unchanged when the meal types cannot be loaded', async () => {
      const { onSubmit } = renderEditing({ mealTypes: { status: 'error' } });

      expect(mealType()).toBeDisabled();
      expect(mealType()).toHaveValue(VEGETARIANA);
      expect(optionTexts(mealType())).toEqual([form.mealTypeNone, 'Vegetariana']);
      await userEvent.type(firstName(), 'ito');
      await userEvent.click(save());

      expect(onSubmit).toHaveBeenCalledExactlyOnceWith({
        ...LOADED,
        firstName: 'Juanito',
        mealTypeId: VEGETARIANA,
      });
    });

    it('shows the current one while loading', () => {
      renderEditing({ mealTypes: { status: 'loading' } });

      expect(mealType()).toBeDisabled();
      expect(mealType()).toHaveValue(VEGETARIANA);
    });

    it('keeps showing the current one, chosen, when it is not among the meal types received', () => {
      renderEditing({
        mealTypes: {
          status: 'loaded',
          mealTypes: mealTypes.filter(({ id }) => id !== VEGETARIANA),
        },
      });

      expect(mealType()).toBeEnabled();
      expect(mealType()).toHaveValue(VEGETARIANA);
      expect(optionTexts(mealType())).toEqual([
        form.mealTypeNone,
        'halal',
        'Sin gluten',
        'Vegetariana',
      ]);
    });

    it('shows "No meal type" for a student without one while they cannot be loaded', () => {
      renderEditing({
        initialValues: { ...LOADED, mealTypeId: '' },
        currentMealType: null,
        mealTypes: { status: 'error' },
      });

      expect(mealType()).toBeDisabled();
      expect(mealType()).toHaveValue('');
    });
  });

  describe('Cancel', () => {
    it('goes back to the list by default', () => {
      renderEditing();

      expect(screen.getByRole('link', { name: form.cancel })).toHaveAttribute('href', '/alumnos');
    });

    it('goes back to the place that the page gives, keeping the filters of the list', () => {
      renderEditing({ cancelTo: '/alumnos?comedor=si&pagina=2' });

      expect(screen.getByRole('link', { name: form.cancel })).toHaveAttribute(
        'href',
        '/alumnos?comedor=si&pagina=2',
      );
    });
  });

  describe('student without course', () => {
    const WITHOUT_COURSE: StudentFormValues = { ...LOADED, courseId: '', classId: '' };

    it('shows the notice linked to the course and removes it when a course is chosen', async () => {
      renderEditing({ initialValues: WITHOUT_COURSE, courseMissingNotice: true });

      const notice = screen.getByText(form.courseMissing);
      expect(course()).toHaveValue('');
      expect(course()).toHaveAccessibleDescription(form.courseMissing);
      expect(notice).toBeVisible();

      await userEvent.selectOptions(course(), COURSE_2);

      expect(screen.queryByText(form.courseMissing)).not.toBeInTheDocument();
    });

    it('does not show the notice by default', () => {
      renderEditing({ initialValues: WITHOUT_COURSE });

      expect(screen.queryByText(form.courseMissing)).not.toBeInTheDocument();
    });

    it('enables Save with another change, but asks for the course and sends nothing', async () => {
      const { onSubmit } = renderEditing({
        initialValues: WITHOUT_COURSE,
        courseMissingNotice: true,
      });
      await userEvent.type(firstName(), 'ito');
      expect(save()).toBeEnabled();

      await userEvent.click(save());

      expect(onSubmit).not.toHaveBeenCalled();
      expect(screen.getByText(form.errors.courseId.REQUIRED)).toBeVisible();
      expect(course()).toHaveFocus();
    });

    it('enables Save by choosing a course and sends it', async () => {
      const { onSubmit } = renderEditing({
        initialValues: WITHOUT_COURSE,
        courseMissingNotice: true,
      });
      expect(save()).toBeDisabled();

      await userEvent.selectOptions(course(), COURSE_2);
      await userEvent.selectOptions(classSelect(), CLASS_2A);
      await userEvent.click(save());

      expect(onSubmit).toHaveBeenCalledExactlyOnceWith({
        ...WITHOUT_COURSE,
        courseId: COURSE_2,
        classId: CLASS_2A,
      });
    });
  });

  it('has no accessibility violations loaded, with changes and with the course notice', async () => {
    const loaded = renderEditing();
    expect(await wcagViolations(loaded.container)).toEqual([]);
    await userEvent.clear(firstName());
    await userEvent.click(save());
    expect(await wcagViolations(loaded.container)).toEqual([]);

    const missing = renderEditing({
      initialValues: { ...LOADED, courseId: '', classId: '' },
      courseMissingNotice: true,
    });
    expect(await wcagViolations(missing.container)).toEqual([]);
  });
});
