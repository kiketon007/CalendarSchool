import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { StrictMode } from 'react';
import { MemoryRouter, Route, Routes, type InitialEntry } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import es from '../i18n/es.json';
import i18n from '../i18n/i18n';
import { sessionService, type SessionData } from '../services/sessionService';
import { subjectsService, type Subject, type SubjectsOutcome } from '../services/subjectsService';
import { SessionProvider } from '../session/SessionProvider';
import { SubjectsPage } from './SubjectsPage';

const texts = es.subjects;

function sessionOf(role: 'ADMIN' | 'MEMBER'): SessionData {
  return {
    session: { accessToken: 'signed.access.token', expiresIn: 900 },
    user: {
      id: '0192f5a0-0000-7000-8000-0000000000a1',
      email: 'jose.garcia@example.com',
      firstName: 'José María',
      lastName: 'García-López',
      role,
      defaultClassId: null,
    },
    school: { id: '0192f5a0-0000-7000-8000-000000000001', name: 'CEIP Lluís Vives' },
  };
}

const CREATED_AT = '2026-10-26T09:30:00.000Z';

const english: Subject = {
  id: 'sub-1',
  name: 'Inglés',
  code: 'ING',
  type: 'CORE',
  status: 'ACTIVE',
  description: null,
  color: 'blue',
  createdAt: CREATED_AT,
  courses: [
    { id: 'c1', name: '1º Primaria', sessionsPerWeek: 3, constraintCount: 0, assignmentCount: 0 },
    { id: 'c2', name: '2º Primaria', sessionsPerWeek: 1, constraintCount: 0, assignmentCount: 0 },
  ],
};

const programming: Subject = {
  id: 'sub-2',
  name: 'Programación',
  code: null,
  type: 'CUSTOM',
  status: 'ACTIVE',
  description: 'Robótica y código',
  color: 'purple',
  createdAt: CREATED_AT,
  courses: [
    { id: 'c3', name: '4º Primaria', sessionsPerWeek: 2, constraintCount: 0, assignmentCount: 0 },
  ],
};

const french: Subject = {
  id: 'sub-3',
  name: 'Francés',
  code: 'FR-2',
  type: 'ELECTIVE',
  status: 'INACTIVE',
  description: null,
  color: 'red',
  createdAt: CREATED_AT,
  courses: [],
};

async function wcagViolations(container: HTMLElement): Promise<string[]> {
  const results = await axe.run(container, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return results.violations.map((violation) => `${violation.id}: ${violation.help}`);
}

describe('SubjectsPage', () => {
  let refresh: MockInstance<typeof sessionService.refresh>;
  let list: MockInstance<typeof subjectsService.list>;

  function signInAs(role: 'ADMIN' | 'MEMBER') {
    refresh.mockResolvedValue({ status: 'authenticated', data: sessionOf(role) });
  }

  beforeEach(() => {
    refresh = vi.spyOn(sessionService, 'refresh');
    signInAs('MEMBER');
    list = vi.spyOn(subjectsService, 'list');
  });

  afterEach(async () => {
    refresh.mockRestore();
    list.mockRestore();
    await i18n.changeLanguage('es');
  });

  function renderPage(entry: InitialEntry = '/asignaturas', strict = false) {
    const tree = (
      <MemoryRouter initialEntries={[entry]}>
        <SessionProvider>
          <Routes>
            <Route path="/asignaturas" element={<SubjectsPage />} />
            <Route path="/asignaturas/nueva" element={<div data-testid="create-subject-page" />} />
            <Route
              path="/asignaturas/:id/editar"
              element={<div data-testid="edit-subject-page" />}
            />
          </Routes>
        </SessionProvider>
      </MemoryRouter>
    );
    return render(strict ? <StrictMode>{tree}</StrictMode> : tree);
  }

  function resolvedList(outcome: SubjectsOutcome) {
    list.mockResolvedValue(outcome);
  }

  function loaded(...subjects: Subject[]) {
    resolvedList({ status: 'loaded', subjects });
  }

  const article = (name: string) => screen.getByRole('article', { name });

  describe('loading the list', () => {
    it('asks for the list once, also in strict mode, and shows that it is loading', async () => {
      loaded(english);
      renderPage('/asignaturas', true);

      expect(screen.getByRole('status')).toHaveTextContent(texts.loading);
      await screen.findByRole('heading', { name: 'Inglés' });

      expect(list).toHaveBeenCalledTimes(1);
    });

    it('shows an alert with a button to retry when it fails, and asks again when it is pressed', async () => {
      const user = userEvent.setup();
      resolvedList({ status: 'unavailable' });
      renderPage();

      expect(await screen.findByRole('alert')).toHaveTextContent(texts.loadError);

      loaded(english);
      await user.click(screen.getByRole('button', { name: texts.retry }));

      expect(await screen.findByRole('heading', { name: 'Inglés' })).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(list).toHaveBeenCalledTimes(2);
    });

    it('shows nothing of its own when the session is no longer valid: the layout redirects', async () => {
      resolvedList({ status: 'unauthenticated' });
      renderPage();

      await waitFor(() => {
        expect(list).toHaveBeenCalledOnce();
      });
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(screen.queryByRole('article')).not.toBeInTheDocument();
    });
  });

  describe('each subject', () => {
    it('shows its name, code, type, status and color, with the color named', async () => {
      loaded(english, programming, french);
      renderPage();

      const card = within(await screen.findByRole('article', { name: 'Inglés' }));
      expect(card.getByRole('heading', { level: 3, name: 'Inglés' })).toBeInTheDocument();
      expect(card.getByText('Código ING')).toBeInTheDocument();
      expect(card.getByText('Troncal')).toBeInTheDocument();
      expect(card.getByText('Activa')).toBeInTheDocument();
      expect(card.getByRole('img', { name: 'Color: Azul' })).toBeInTheDocument();
      expect(within(article('Francés')).getByText('Inactiva')).toBeInTheDocument();
      expect(within(article('Francés')).getByText('Optativa')).toBeInTheDocument();
      expect(within(article('Programación')).getByText('Propia del centro')).toBeInTheDocument();
    });

    it('does not show a code for a subject that has none', async () => {
      loaded(programming);
      renderPage();

      await screen.findByRole('article', { name: 'Programación' });

      expect(screen.queryByText(/^Código/u)).not.toBeInTheDocument();
    });

    it('shows the description as plain text when it has one', async () => {
      loaded({ ...programming, description: '<b>Robótica</b> y código' });
      renderPage();

      const card = within(await screen.findByRole('article', { name: 'Programación' }));

      expect(card.getByText('<b>Robótica</b> y código')).toBeInTheDocument();
      expect(card.queryByRole('strong')).not.toBeInTheDocument();
    });

    it('lists the subjects in the order the server sends them', async () => {
      loaded(programming, english, french);
      renderPage();

      await screen.findByRole('article', { name: 'Inglés' });

      expect(
        screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent),
      ).toEqual(['Programación', 'Inglés', 'Francés']);
    });

    it('summarizes the courses and the weekly sessions, with the plural of each number', async () => {
      loaded(english, programming);
      renderPage();

      await screen.findByRole('article', { name: 'Inglés' });

      expect(
        within(article('Inglés')).getByRole('button', {
          name: '2 cursos · 4 sesiones a la semana',
        }),
      ).toBeInTheDocument();
      expect(
        within(article('Programación')).getByRole('button', {
          name: '1 curso · 2 sesiones a la semana',
        }),
      ).toBeInTheDocument();
    });

    it('uses the singular for one session a week', async () => {
      loaded({
        ...programming,
        courses: [
          {
            id: 'c3',
            name: '4º Primaria',
            sessionsPerWeek: 1,
            constraintCount: 0,
            assignmentCount: 0,
          },
        ],
      });
      renderPage();

      expect(
        await screen.findByRole('button', { name: '1 curso · 1 sesión a la semana' }),
      ).toBeInTheDocument();
    });

    it('shows "No courses" with a visible note, and nothing to expand, when it has no courses', async () => {
      loaded(french);
      renderPage();

      const card = within(await screen.findByRole('article', { name: 'Francés' }));

      expect(card.getByText(texts.list.noCourses)).toBeInTheDocument();
      expect(card.getByText(texts.list.noCoursesHint)).toBeInTheDocument();
      expect(card.queryByRole('button')).not.toBeInTheDocument();
    });
  });

  describe('expanding the courses', () => {
    it('shows each course with its sessions when the summary is pressed, and hides them when it is pressed again', async () => {
      const user = userEvent.setup();
      loaded(english);
      renderPage();
      const toggle = await screen.findByRole('button', {
        name: '2 cursos · 4 sesiones a la semana',
      });

      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByText('1º Primaria: 3 sesiones')).not.toBeInTheDocument();

      await user.click(toggle);

      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      const courses = screen.getByRole('list', { name: 'Cursos de Inglés' });
      expect(
        within(courses)
          .getAllByRole('listitem')
          .map((item) => item.textContent),
      ).toEqual(['1º Primaria: 3 sesiones', '2º Primaria: 1 sesión']);
      expect(toggle).toHaveAttribute('aria-controls', courses.id);

      await user.click(toggle);

      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByRole('list', { name: 'Cursos de Inglés' })).not.toBeInTheDocument();
    });

    it('adds the number of rules to the course, with the singular and the plural, and nothing when there are none', async () => {
      const user = userEvent.setup();
      loaded({
        ...english,
        courses: [
          {
            id: 'c1',
            name: '1º Primaria',
            sessionsPerWeek: 4,
            constraintCount: 1,
            assignmentCount: 0,
          },
          {
            id: 'c2',
            name: '2º Primaria',
            sessionsPerWeek: 3,
            constraintCount: 2,
            assignmentCount: 0,
          },
          {
            id: 'c3',
            name: '3º Primaria',
            sessionsPerWeek: 1,
            constraintCount: 0,
            assignmentCount: 0,
          },
        ],
      });
      renderPage();
      await user.click(await screen.findByRole('button', { name: /3 cursos/ }));

      const courses = screen.getByRole('list', { name: 'Cursos de Inglés' });
      expect(
        within(courses)
          .getAllByRole('listitem')
          .map((item) => item.textContent),
      ).toEqual([
        '1º Primaria: 4 sesiones · 1 regla',
        '2º Primaria: 3 sesiones · 2 reglas',
        '3º Primaria: 1 sesión',
      ]);
    });

    it('expands each subject on its own', async () => {
      const user = userEvent.setup();
      loaded(english, programming);
      renderPage();
      await screen.findByRole('article', { name: 'Inglés' });

      await user.click(
        within(article('Programación')).getByRole('button', {
          name: '1 curso · 2 sesiones a la semana',
        }),
      );

      expect(screen.getByRole('list', { name: 'Cursos de Programación' })).toBeInTheDocument();
      expect(screen.queryByRole('list', { name: 'Cursos de Inglés' })).not.toBeInTheDocument();
    });
  });

  describe('filtering and searching', () => {
    const names = () => screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);

    async function renderThree() {
      loaded(english, programming, french);
      renderPage();
      await screen.findByRole('article', { name: 'Inglés' });
      return userEvent.setup();
    }

    it('filters by type', async () => {
      const user = await renderThree();

      await user.selectOptions(screen.getByLabelText(texts.filters.type), 'CORE');

      expect(names()).toEqual(['Inglés']);
    });

    it('filters by status', async () => {
      const user = await renderThree();

      await user.selectOptions(screen.getByLabelText(texts.filters.status), 'INACTIVE');

      expect(names()).toEqual(['Francés']);
    });

    it('searches by name, without capitals or accents, and by code', async () => {
      const user = await renderThree();
      const search = screen.getByLabelText(texts.filters.search);

      await user.type(search, 'PROG');
      expect(names()).toEqual(['Programación']);

      await user.clear(search);
      await user.type(search, 'fr-2');
      expect(names()).toEqual(['Francés']);

      await user.clear(search);
      await user.type(search, 'ingles');
      expect(names()).toEqual(['Inglés']);
    });

    it('combines the filters and shows that nothing matches, with the full list back when they are cleared', async () => {
      const user = await renderThree();

      await user.selectOptions(screen.getByLabelText(texts.filters.type), 'CORE');
      await user.selectOptions(screen.getByLabelText(texts.filters.status), 'INACTIVE');

      expect(screen.getByRole('status')).toHaveTextContent(texts.noMatches);
      expect(screen.queryByRole('article')).not.toBeInTheDocument();

      await user.selectOptions(screen.getByLabelText(texts.filters.type), '');
      await user.selectOptions(screen.getByLabelText(texts.filters.status), '');

      expect(names()).toEqual(['Inglés', 'Programación', 'Francés']);
      expect(screen.queryByText(texts.noMatches)).not.toBeInTheDocument();
    });

    it('offers "All" first in each filter', async () => {
      await renderThree();

      for (const label of [texts.filters.type, texts.filters.status]) {
        const first = within(screen.getByLabelText(label)).getAllByRole('option')[0];
        expect(first).toHaveTextContent(texts.filters.all);
        expect(screen.getByLabelText(label)).toHaveValue('');
      }
    });

    it('keeps an expanded subject expanded while it stays in the list', async () => {
      const user = await renderThree();
      await user.click(screen.getByRole('button', { name: '2 cursos · 4 sesiones a la semana' }));

      await user.type(screen.getByLabelText(texts.filters.search), 'ing');

      expect(screen.getByRole('list', { name: 'Cursos de Inglés' })).toBeInTheDocument();
    });

    it('does not show the filters when there are no subjects', async () => {
      loaded();
      renderPage();

      await screen.findByText(texts.empty);

      expect(screen.queryByLabelText(texts.filters.search)).not.toBeInTheDocument();
    });
  });

  describe('by role', () => {
    it('shows an administrator the button to create, even with subjects', async () => {
      signInAs('ADMIN');
      loaded(english);
      renderPage();

      const link = await screen.findByRole('link', { name: texts.create });

      expect(link).toHaveAttribute('href', '/asignaturas/nueva');
      expect(screen.queryByText(texts.readOnly)).not.toBeInTheDocument();
    });

    it('shows a member the subjects, no button to create, and why', async () => {
      loaded(english);
      renderPage();

      await screen.findByRole('article', { name: 'Inglés' });

      expect(screen.queryByRole('link', { name: texts.create })).not.toBeInTheDocument();
      expect(screen.getByText(texts.readOnly)).toBeInTheDocument();
    });

    it('shows an administrator a link to edit each subject, named after it', async () => {
      signInAs('ADMIN');
      loaded(english, programming);
      renderPage();

      const edit = await screen.findByRole('link', { name: 'Editar Inglés' });

      expect(edit).toHaveAttribute('href', '/asignaturas/sub-1/editar');
      expect(edit).toHaveTextContent(texts.edit);
      expect(screen.getByRole('link', { name: 'Editar Programación' })).toHaveAttribute(
        'href',
        '/asignaturas/sub-2/editar',
      );
      expect(within(article('Inglés')).getAllByRole('link')).toHaveLength(2);
    });

    it('offers to edit a subject without courses and an inactive one too', async () => {
      signInAs('ADMIN');
      loaded(french);
      renderPage();

      expect(await screen.findByRole('link', { name: 'Editar Francés' })).toBeInTheDocument();
    });

    it('shows a member no link to edit', async () => {
      loaded(english, programming);
      renderPage();

      await screen.findByRole('article', { name: 'Inglés' });

      expect(screen.queryByRole('link', { name: /^Editar/u })).not.toBeInTheDocument();
    });

    it('makes the name of each subject a link to its edition for an administrator, inside the heading', async () => {
      signInAs('ADMIN');
      loaded(english, programming);
      renderPage();

      const heading = await screen.findByRole('heading', { level: 3, name: 'Inglés' });

      expect(within(heading).getByRole('link', { name: 'Inglés' })).toHaveAttribute(
        'href',
        '/asignaturas/sub-1/editar',
      );
      expect(screen.getByRole('link', { name: 'Programación' })).toHaveAttribute(
        'href',
        '/asignaturas/sub-2/editar',
      );
      expect(article('Inglés')).toBeInTheDocument();
    });

    it('also links the name of an inactive subject, which keeps its badge', async () => {
      signInAs('ADMIN');
      loaded(french);
      renderPage();

      expect(await screen.findByRole('link', { name: 'Francés' })).toHaveAttribute(
        'href',
        '/asignaturas/sub-3/editar',
      );
      expect(within(article('Francés')).getByText('Inactiva')).toBeInTheDocument();
    });

    it('leaves the color and the code out of the name link', async () => {
      signInAs('ADMIN');
      loaded(english);
      renderPage();

      const link = await screen.findByRole('link', { name: 'Inglés' });

      expect(link).toHaveTextContent(/^Inglés$/u);
      expect(within(link).queryByRole('img')).not.toBeInTheDocument();
      expect(within(article('Inglés')).getByRole('img', { name: 'Color: Azul' })).toBeVisible();
    });

    it('goes to the edition when the name is pressed', async () => {
      signInAs('ADMIN');
      loaded(english);
      renderPage('/asignaturas');
      const user = userEvent.setup();

      await user.click(await screen.findByRole('link', { name: 'Inglés' }));

      expect(await screen.findByTestId('edit-subject-page')).toBeInTheDocument();
    });

    it('has no accessibility violations with the name links of an administrator', async () => {
      signInAs('ADMIN');
      loaded(english, programming, french);

      const { container } = renderPage();
      await screen.findByRole('link', { name: 'Inglés' });

      expect(await wcagViolations(container)).toEqual([]);
    });

    it('keeps the name of a subject as plain text for a member', async () => {
      loaded(english);
      renderPage();

      const heading = await screen.findByRole('heading', { level: 3, name: 'Inglés' });

      expect(within(heading).queryByRole('link')).not.toBeInTheDocument();
    });

    it('shows the empty state with the button to an administrator', async () => {
      signInAs('ADMIN');
      loaded();
      renderPage();

      expect(await screen.findByText(texts.empty)).toBeInTheDocument();
      expect(screen.getByText(texts.emptyHint)).toBeInTheDocument();
      expect(screen.getAllByRole('link', { name: texts.create })).toHaveLength(1);
    });

    it('shows the empty state without button to a member', async () => {
      loaded();
      renderPage();

      expect(await screen.findByText(texts.empty)).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: texts.create })).not.toBeInTheDocument();
      expect(screen.getByText(texts.readOnly)).toBeInTheDocument();
    });
  });

  describe('the notice of arrival', () => {
    const arriving = (state: unknown) => ({ pathname: '/asignaturas', state });

    it('shows the created subject as plain text in a status, not an alert', async () => {
      loaded(english);
      renderPage(arriving({ subjectCreated: 'Inglés <b>2</b>' }) as InitialEntry);

      const notice = await screen.findByText('Asignatura «Inglés <b>2</b>» creada');

      expect(notice).toHaveAttribute('role', 'status');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('shows the updated subject as plain text in a status, not an alert', async () => {
      loaded(english);
      renderPage(arriving({ subjectUpdated: 'Inglés <b>2</b>' }) as InitialEntry);

      const notice = await screen.findByText('Asignatura «Inglés <b>2</b>» actualizada');

      expect(notice).toHaveAttribute('role', 'status');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it.each([
      ['an empty text', { subjectCreated: '' }],
      ['a number', { subjectCreated: 5 }],
      ['another property', { courseCreated: 'Inglés' }],
      ['an empty updated text', { subjectUpdated: '' }],
      ['an updated number', { subjectUpdated: 5 }],
      ['another updated property', { courseUpdated: 'Inglés' }],
      ['no object', 'Inglés'],
    ])('ignores %s', async (_name, state) => {
      loaded(english);
      renderPage(arriving(state) as InitialEntry);

      await screen.findByRole('article', { name: 'Inglés' });

      expect(screen.queryByText(/(creada|actualizada)$/u)).not.toBeInTheDocument();
    });
  });

  describe('deleting a subject', () => {
    let remove: MockInstance<typeof subjectsService.delete>;

    beforeEach(() => {
      signInAs('ADMIN');
      loaded(english, programming, french);
      remove = vi
        .spyOn(subjectsService, 'delete')
        .mockResolvedValue({ status: 'deleted', id: 'sub-1' });
    });

    afterEach(() => {
      remove.mockRestore();
    });

    const deleteButton = (name: string) => screen.getByRole('button', { name: `Borrar ${name}` });
    const dialog = () => screen.findByRole('dialog');
    const dialogClosed = () =>
      waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });

    async function confirmDeletion(name: string) {
      await userEvent.click(deleteButton(name));
      const open = await dialog();
      await userEvent.click(within(open).getByRole('button', { name: texts.delete.confirm }));
    }

    it('offers "Delete" on every card to an administrator, named after the subject, and not to a member', async () => {
      const admin = renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Inglés' });
      expect(screen.getAllByRole('button', { name: /^Borrar / })).toHaveLength(3);
      expect(deleteButton('Inglés')).toHaveTextContent('Borrar');
      admin.unmount();

      signInAs('MEMBER');
      renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Inglés' });
      expect(screen.queryByRole('button', { name: /^Borrar / })).not.toBeInTheDocument();
    });

    it('tells in the dialog how many rules of its courses will be deleted too, adding them up', async () => {
      list.mockResolvedValue({
        status: 'loaded',
        subjects: [
          {
            ...english,
            courses: [
              {
                id: 'c1',
                name: '1º Primaria',
                sessionsPerWeek: 3,
                constraintCount: 2,
                assignmentCount: 0,
              },
              {
                id: 'c2',
                name: '2º Primaria',
                sessionsPerWeek: 1,
                constraintCount: 1,
                assignmentCount: 0,
              },
            ],
          },
        ],
      });
      renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Inglés' });

      await userEvent.click(deleteButton('Inglés'));

      expect(await dialog()).toHaveTextContent('Se borrarán también 3 reglas de reparto.');
    });

    it('opens the dialog with the data of the card, asking for nothing and deleting nothing', async () => {
      renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Inglés' });

      await userEvent.click(deleteButton('Inglés'));

      const open = await dialog();
      expect(open).toHaveAccessibleName('¿Borrar la asignatura «Inglés»?');
      expect(open).toHaveTextContent('Se imparte en: 1º Primaria, 2º Primaria');
      expect(open).toHaveTextContent(texts.delete.inactivateHint);
      expect(remove).not.toHaveBeenCalled();
      expect(list).toHaveBeenCalledOnce();
    });

    it('says that a subject without courses is not taught in any', async () => {
      renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Francés' });

      await userEvent.click(deleteButton('Francés'));

      expect(await dialog()).toHaveTextContent(texts.delete.noCourses);
    });

    it('removes the subject from the list without asking for it again and says so in a status', async () => {
      renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Inglés' });

      await confirmDeletion('Inglés');
      await dialogClosed();

      const notice = await screen.findByText('Asignatura «Inglés» eliminada');
      expect(notice.closest('[role="status"]')).not.toBeNull();
      expect(screen.queryByRole('article', { name: 'Inglés' })).not.toBeInTheDocument();
      expect(article('Programación')).toBeVisible();
      expect(remove).toHaveBeenCalledExactlyOnceWith(expect.any(Function), 'sub-1');
      expect(list).toHaveBeenCalledOnce();
    });

    it('keeps the filters and the search after deleting', async () => {
      renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Inglés' });
      await userEvent.type(screen.getByRole('searchbox'), 'pro');
      expect(screen.queryByRole('article', { name: 'Inglés' })).not.toBeInTheDocument();
      await userEvent.selectOptions(screen.getByLabelText(texts.filters.type), 'CUSTOM');
      remove.mockResolvedValue({ status: 'deleted', id: 'sub-2' });

      await confirmDeletion('Programación');
      await dialogClosed();

      expect(screen.getByRole('searchbox')).toHaveValue('pro');
      expect(screen.getByLabelText(texts.filters.type)).toHaveValue('CUSTOM');
    });

    it('shows that nothing matches when the deleted subject was the only one visible', async () => {
      renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Inglés' });
      await userEvent.type(screen.getByRole('searchbox'), 'ING');
      expect(screen.getAllByRole('article')).toHaveLength(1);

      await confirmDeletion('Inglés');
      await dialogClosed();

      expect(await screen.findByText(texts.noMatches)).toBeVisible();
      expect(screen.queryByRole('article')).not.toBeInTheDocument();
    });

    it('shows the empty state when the last subject is deleted', async () => {
      loaded(french);
      remove.mockResolvedValue({ status: 'deleted', id: 'sub-3' });
      renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Francés' });

      await confirmDeletion('Francés');
      await dialogClosed();

      expect(await screen.findByText(texts.empty)).toBeVisible();
      expect(screen.queryByRole('article')).not.toBeInTheDocument();
      expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    });

    it('moves the focus to the title after deleting, since the button of the card is gone', async () => {
      renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Inglés' });

      await confirmDeletion('Inglés');

      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
      });
    });

    it('replaces the notice that came with the navigation with its own', async () => {
      renderPage({ pathname: '/asignaturas', state: { subjectUpdated: 'Programación' } });
      await screen.findByText('Asignatura «Programación» actualizada');

      await confirmDeletion('Inglés');
      await dialogClosed();

      expect(await screen.findByText('Asignatura «Inglés» eliminada')).toBeVisible();
      expect(screen.queryByText('Asignatura «Programación» actualizada')).not.toBeInTheDocument();
    });

    it('says that the subject no longer exists and asks for the list again when it was already gone', async () => {
      remove.mockResolvedValue({ status: 'notFound' });
      renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Inglés' });
      loaded(programming, french);

      await confirmDeletion('Inglés');
      await dialogClosed();

      expect(await screen.findByText(texts.delete.gone)).toBeVisible();
      await waitFor(() => {
        expect(screen.queryByRole('article', { name: 'Inglés' })).not.toBeInTheDocument();
      });
      expect(list).toHaveBeenCalledTimes(2);
    });

    it('keeps the card and shows the error inside the dialog when the deletion fails, also with a 403', async () => {
      remove.mockResolvedValue({ status: 'forbidden' });
      renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Inglés' });

      await confirmDeletion('Inglés');

      const open = await dialog();
      expect(await within(open).findByRole('alert')).toHaveTextContent(texts.delete.error);
      expect(article('Inglés')).toBeVisible();
      expect(screen.queryByText(/eliminada/)).not.toBeInTheDocument();
    });

    it('deletes nothing and gives the focus back to the button when the dialog is cancelled', async () => {
      renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Inglés' });
      await userEvent.click(deleteButton('Inglés'));
      const open = await dialog();

      await userEvent.click(within(open).getByRole('button', { name: texts.delete.cancel }));

      await dialogClosed();
      expect(remove).not.toHaveBeenCalled();
      expect(article('Inglés')).toBeVisible();
      expect(deleteButton('Inglés')).toHaveFocus();
    });

    it('has no accessibility violations with the dialog open and with the notice of the deletion', async () => {
      const view = renderPage();
      await screen.findByRole('heading', { level: 3, name: 'Inglés' });
      await userEvent.click(deleteButton('Inglés'));
      await dialog();
      expect(await wcagViolations(document.body)).toEqual([]);

      await userEvent.click(screen.getByRole('button', { name: texts.delete.confirm }));
      await dialogClosed();
      await screen.findByText('Asignatura «Inglés» eliminada');
      expect(await wcagViolations(view.container)).toEqual([]);
    });
  });

  describe('accessibility and language', () => {
    it('has no WCAG 2.1 AA violations with subjects, one of them expanded', async () => {
      const user = userEvent.setup();
      signInAs('ADMIN');
      loaded(english, programming, french);
      const { container } = renderPage();
      await user.click(
        await screen.findByRole('button', { name: '2 cursos · 4 sesiones a la semana' }),
      );

      await expect(wcagViolations(container)).resolves.toEqual([]);
    });

    it('has no violations empty, while loading or with an error', async () => {
      loaded();
      const empty = renderPage();
      await screen.findByText(texts.empty);
      await expect(wcagViolations(empty.container)).resolves.toEqual([]);
      empty.unmount();

      resolvedList({ status: 'unavailable' });
      const failed = renderPage();
      await screen.findByRole('alert');
      await expect(wcagViolations(failed.container)).resolves.toEqual([]);
    });

    it('has no violations while loading or with no matches for the filters', async () => {
      list.mockReturnValue(new Promise(() => undefined));
      const loading = renderPage();
      await expect(wcagViolations(loading.container)).resolves.toEqual([]);
      loading.unmount();

      const user = userEvent.setup();
      signInAs('ADMIN');
      loaded(english, french);
      const { container } = renderPage();
      await user.type(await screen.findByRole('searchbox', { name: texts.filters.search }), 'zzz');
      await screen.findByTestId('subjects-count');

      await expect(wcagViolations(container)).resolves.toEqual([]);
    });

    it('speaks English when the language changes', async () => {
      await i18n.changeLanguage('en');
      loaded(english);
      renderPage();

      expect(
        await screen.findByRole('heading', { level: 1, name: 'Subjects' }),
      ).toBeInTheDocument();
      expect(
        within(screen.getByRole('article', { name: 'Inglés' })).getByText('Core'),
      ).toBeInTheDocument();
      expect(screen.getByRole('img', { name: 'Color: Blue' })).toBeInTheDocument();
    });
  });

  describe('list page layout', () => {
    const regionName = texts.listTitle;
    const region = () => screen.getByRole('region', { name: regionName });

    it('renders the page header with the eyebrow, the h1, the description and the create action', async () => {
      signInAs('ADMIN');
      loaded(english);
      renderPage();

      await screen.findByRole('region', { name: regionName });
      expect(document.querySelector('.cs-eyebrow')).toHaveTextContent(texts.eyebrow);
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(texts.title);
      expect(screen.getByText(texts.description)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: texts.create })).toBeVisible();
    });

    it('does not offer to create to a member, who is told why outside the block', async () => {
      loaded(english);
      renderPage();

      await screen.findByRole('region', { name: regionName });
      expect(screen.queryByRole('link', { name: texts.create })).not.toBeInTheDocument();
      expect(region()).not.toContainElement(screen.getByText(texts.readOnly));
    });

    it('shows the list in a region with the total in its header and the filters inside', async () => {
      loaded(english, programming, french);
      renderPage();

      await screen.findByRole('region', { name: regionName });
      expect(within(region()).getByRole('heading', { level: 2 })).toHaveTextContent(regionName);
      expect(within(region()).getByText('3 asignaturas')).toHaveClass('cs-list-count');
      expect(within(region()).getByRole('searchbox', { name: texts.filters.search })).toBeVisible();
      expect(within(region()).getByLabelText(texts.filters.type)).toBeVisible();
      expect(within(region()).getByLabelText(texts.filters.status)).toBeVisible();
    });

    it('uses the singular for one subject', async () => {
      loaded(english);
      renderPage();

      await screen.findByRole('region', { name: regionName });
      expect(within(region()).getByText('1 asignatura')).toHaveClass('cs-list-count');
    });

    it('shows the search icon as decoration', async () => {
      loaded(english);
      renderPage();

      await screen.findByRole('region', { name: regionName });
      const icon = region().querySelector('.cs-search .cs-search-icon');
      expect(icon).not.toBeNull();
      expect(icon).toHaveAttribute('aria-hidden', 'true');
    });

    it('shows no count while loading, with an error or empty, and keeps their content inside', async () => {
      list.mockReturnValue(new Promise(() => undefined));
      const loading = renderPage();
      expect(within(region()).getByText(texts.loading)).toBeInTheDocument();
      expect(region().querySelector('.cs-list-count')).toBeNull();
      loading.unmount();

      resolvedList({ status: 'unavailable' });
      const failed = renderPage();
      expect(await within(region()).findByText(texts.loadError)).toBeInTheDocument();
      expect(region().querySelector('.cs-list-count')).toBeNull();
      failed.unmount();

      loaded();
      renderPage();
      expect(await within(region()).findByText(texts.empty)).toBeInTheDocument();
      expect(region().querySelector('.cs-list-count')).toBeNull();
      expect(within(region()).queryByRole('searchbox')).toBeNull();
    });

    it('keeps the notices outside the block', async () => {
      loaded(english);
      renderPage({ pathname: '/asignaturas', state: { subjectCreated: 'Inglés' } });

      const notice = await screen.findByText(texts.created.replace('{{name}}', 'Inglés'));
      expect(region()).not.toContainElement(notice);
    });

    it('shows no line of results without filters', async () => {
      loaded(english, programming);
      renderPage();

      await screen.findByRole('region', { name: regionName });
      expect(screen.queryByTestId('subjects-count')).toBeNull();
    });

    it('shows "Showing N of M" in a status, keeping the total in the header, when filtering', async () => {
      const user = userEvent.setup();
      loaded(english, programming, french);
      renderPage();

      await screen.findByRole('region', { name: regionName });
      await user.type(screen.getByRole('searchbox', { name: texts.filters.search }), 'ing');

      const results = screen.getByTestId('subjects-count');
      expect(results).toHaveAttribute('role', 'status');
      expect(results).toHaveTextContent('Mostrando 1 de 3 asignaturas');
      expect(region()).toContainElement(results);
      expect(within(region()).getByText('3 asignaturas')).toHaveClass('cs-list-count');
    });

    it('does not count a search of only spaces as a filter', async () => {
      const user = userEvent.setup();
      loaded(english, programming);
      renderPage();

      await screen.findByRole('region', { name: regionName });
      await user.type(screen.getByRole('searchbox', { name: texts.filters.search }), '   ');

      expect(screen.queryByTestId('subjects-count')).toBeNull();
    });

    it('says that nothing matches and offers to clear the filters, which clears them and focuses the search', async () => {
      const user = userEvent.setup();
      loaded(english, programming, french);
      renderPage();

      await screen.findByRole('region', { name: regionName });
      const search = screen.getByRole('searchbox', { name: texts.filters.search });
      await user.type(search, 'zzz');
      await user.selectOptions(screen.getByLabelText(texts.filters.type), 'CORE');

      expect(screen.getByTestId('subjects-count')).toHaveTextContent(texts.noMatches);
      expect(screen.queryByRole('article')).toBeNull();

      await user.click(screen.getByRole('button', { name: texts.filters.clear }));

      expect(search).toHaveValue('');
      expect(screen.getByLabelText(texts.filters.type)).toHaveValue('');
      expect(search).toHaveFocus();
      expect(screen.queryByTestId('subjects-count')).toBeNull();
      expect(screen.getAllByRole('article')).toHaveLength(3);
    });

    it('lists each subject as a row with a named article and its name in an h3, without cards', async () => {
      signInAs('ADMIN');
      loaded(english, french);
      renderPage();

      const rows = within(await screen.findByRole('region', { name: regionName })).getByRole(
        'list',
      );
      expect(rows).toHaveAccessibleName(regionName);
      const items = within(rows).getAllByRole('listitem');
      expect(items).toHaveLength(2);
      expect(items[0]).toHaveClass('cs-list-item');
      expect(
        within(article('Inglés')).getByRole('heading', { level: 3, name: 'Inglés' }),
      ).toBeInTheDocument();
      expect(region().querySelectorAll('.card')).toHaveLength(0);
      expect(within(article('Inglés')).getByRole('link', { name: /Editar/ })).toBeVisible();
      expect(within(article('Inglés')).getByRole('button', { name: /Borrar/ })).toBeVisible();
    });
  });
});
