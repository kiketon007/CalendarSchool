import es from '../../src/i18n/es.json';

const PASSWORD = 'Secreta123!';

/** Cada ejecución del E2E parte de una base vacía; los datos únicos evitan choques entre tests. */
const runId = Date.now();
let sequence = 0;
function uniqueAdmin() {
  sequence += 1;
  const id = `${runId}p${sequence}`;
  return {
    schoolName: `Colegio Profesores ${id}`,
    email: `profesores.${id}@example.com`,
    password: PASSWORD,
    municipalityCode: '46250',
    firstName: 'José María',
    lastName: 'García-López',
  };
}
type TestAdmin = ReturnType<typeof uniqueAdmin>;

/** Alta directa por la API: deja la sesión del administrador en el navegador. */
function registerViaApi(admin: TestAdmin) {
  return cy.request({
    method: 'POST',
    url: '/api/auth/register',
    body: { ...admin, privacyPolicyAccepted: true, captcha: { version: 'v3', token: 'e2e' } },
  });
}

const form = es.professors.form;
const professorsLink = () =>
  cy.contains('[aria-label="' + es.header.navigation + '"] a', es.header.professors);
const firstNameField = () => cy.get('#professor-firstName');
const lastNameField = () => cy.get('#professor-lastName');
const positionField = () => cy.get('#professor-position');
const classField = () => cy.get('#professor-classId');
const saveButton = () => cy.contains('button', form.save);

/** Fila del profesor en la tabla del listado (desde 768 px). */
/** El total de la cabecera del bloque «Equipo docente». */
const total = () => cy.get('.cs-list-count');
const professorRow = (name: string) => cy.contains('tbody th[scope="row"]', name).parent('tr');

/** Da el access token de la sesión del navegador (el `refresh` lo emite con la cookie). */
function withAccessToken(use: (accessToken: string) => void) {
  cy.request({
    method: 'POST',
    url: '/api/auth/refresh',
    headers: { Origin: 'http://localhost:4173' },
  }).then((refreshed) => {
    use(
      (refreshed.body as { data: { session: { accessToken: string } } }).data.session.accessToken,
    );
  });
}

interface ApiCourse {
  id: string;
  name: string;
  classes: { id: string; name: string }[];
}

/** Crea un curso por la API y da el curso creado. */
function createCourseViaApi(name: string, classNames: string[], use?: (course: ApiCourse) => void) {
  withAccessToken((accessToken) => {
    cy.request({
      method: 'POST',
      url: '/api/courses',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: { name, classes: classNames.map((className) => ({ name: className })) },
    }).then((response) => {
      expect(response.status).to.equal(201);
      use?.((response.body as { data: { course: ApiCourse } }).data.course);
    });
  });
}

/** Crea un profesor por la API con la sesión del navegador. */
function createProfessorViaApi(firstName: string, lastName: string, classId?: string) {
  withAccessToken((accessToken) => {
    cy.request({
      method: 'POST',
      url: '/api/professors',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: { firstName, lastName, ...(classId === undefined ? {} : { classId }) },
    })
      .its('status')
      .should('equal', 201);
  });
}

/** Da el id de un profesor ya creado, buscándolo por su nombre en el listado de la API. */
function withProfessorId(firstName: string, use: (professorId: string) => void) {
  withAccessToken((accessToken) => {
    cy.request({
      method: 'GET',
      url: '/api/professors',
      headers: { Authorization: `Bearer ${accessToken}` },
    }).then((response) => {
      const professors = (
        response.body as { data: { professors: { id: string; firstName: string }[] } }
      ).data.professors;
      use(professors.find((professor) => professor.firstName === firstName)?.id ?? '');
    });
  });
}

/** Cambia por la API el tutor de una clase de un curso, como haría otra persona a la vez. */
function setTutorViaApi(course: ApiCourse, className: string, professorId: string) {
  withAccessToken((accessToken) => {
    cy.request({
      method: 'PUT',
      url: `/api/courses/${course.id}`,
      headers: { Authorization: `Bearer ${accessToken}` },
      body: {
        name: course.name,
        classes: course.classes.map((schoolClass) => ({
          id: schoolClass.id,
          name: schoolClass.name,
          ...(schoolClass.name === className && { tutorId: professorId }),
        })),
      },
    })
      .its('status')
      .should('equal', 200);
  });
}

describe('professors', () => {
  beforeEach(() => {
    cy.intercept('POST', '/api/professors').as('createProfessor');
    cy.intercept('GET', '/api/professors').as('listProfessors');
    cy.intercept('GET', '/api/courses').as('listCourses');
  });

  it('lets an administrator create a professor with a class and see them in the list, in "Tutores" and in the edit row', () => {
    registerViaApi(uniqueAdmin());
    createCourseViaApi('1º Primaria', ['A', 'B']);
    cy.visit('/onboarding');

    professorsLink().click();

    cy.wait('@listProfessors').its('response.statusCode').should('equal', 200);
    cy.location('pathname').should('equal', '/profesores');
    cy.contains(es.professors.empty).should('be.visible');
    cy.contains('a', es.professors.create).click();
    cy.location('pathname').should('equal', '/profesores/nuevo');

    cy.wait('@listCourses');
    classField().should('be.enabled');
    classField().find('optgroup').should('have.length', 1).and('have.attr', 'label', '1º Primaria');
    classField().find('optgroup option').should('have.length', 2);
    firstNameField().type('Ana');
    lastNameField().type('García');
    positionField().select(es.professors.positions.DIRECTOR);
    classField().select('A');
    saveButton().click();

    cy.wait('@createProfessor').then(({ response }) => {
      expect(response?.statusCode).to.equal(201);
      const professor = (
        response?.body as {
          data: { professor: { subjects: unknown[]; tutoredClass: { name: string } } };
        }
      ).data.professor;
      expect(professor.subjects).to.deep.equal([]);
      expect(professor.tutoredClass.name).to.equal('A');
    });
    cy.location('pathname').should('equal', '/profesores');
    cy.contains('[role="status"]', es.professors.created.replace('{{name}}', 'Ana García')).should(
      'be.visible',
    );
    professorRow('García, Ana').should('contain', 'Tutor de 1º Primaria A');
    // El cargo ya no se ve en el listado (US-UI-EDIT_b): solo en el formulario.
    cy.get('thead th').should('have.length', 4).and('not.contain', 'Cargo');
    professorRow('García, Ana').should('not.contain', es.professors.positions.DIRECTOR);

    cy.contains('[aria-label="' + es.header.navigation + '"] a', es.header.courses).click();
    cy.contains('tbody th[scope="row"]', '1º Primaria')
      .parent('tr')
      .find('td')
      .eq(1)
      .should('have.text', 'A: Ana García');
    cy.get('a[aria-label="Editar 1º Primaria"]').click();
    cy.wait('@listProfessors');
    cy.get('select[aria-label="Tutor de la clase 1"]')
      .find('option:selected')
      .should('have.text', 'Ana García · clase A');
    cy.get('select[aria-label="Tutor de la clase 2"]')
      .find('option:selected')
      .should('have.text', es.courses.form.noTutorOption);
    cy.contains('button', es.courses.form.save).should('be.disabled');

    cy.visit('/profesores/nuevo');
    cy.wait('@listCourses');
    classField().should('be.enabled');
    classField().find('optgroup option').should('have.length', 1).and('have.text', 'B');
  });

  describe('choosing the tutors from the course edition', () => {
    const tutorSelect = (number: number) =>
      cy.get(`select[aria-label="Tutor de la clase ${number}"]`);
    const saveCourse = () => cy.contains('button', es.courses.form.save);
    const tutorsCell = (courseName: string) =>
      cy.contains('tbody th[scope="row"]', courseName).parent('tr').find('td').eq(1);

    it('assigns a tutor to a class and shows it in "Tutores" and in the professors list', () => {
      registerViaApi(uniqueAdmin());
      createCourseViaApi('1º Primaria', ['A', 'B']);
      createProfessorViaApi('Ana', 'García');
      cy.visit('/cursos');
      cy.get('a[aria-label="Editar 1º Primaria"]').click();
      cy.wait('@listProfessors');

      tutorSelect(1).select('Ana García');
      saveCourse().click();

      cy.location('pathname').should('equal', '/cursos');
      tutorsCell('1º Primaria').should('have.text', 'A: Ana García');
      cy.visit('/profesores');
      professorRow('García, Ana').should('contain', 'Tutor de 1º Primaria A');
    });

    it('swaps the tutors of two classes in a single save', () => {
      registerViaApi(uniqueAdmin());
      createCourseViaApi('1º Primaria', ['A', 'B'], (course) => {
        createProfessorViaApi('Ana', 'García', course.classes.find((c) => c.name === 'A')?.id);
        createProfessorViaApi('Luis', 'Ruiz', course.classes.find((c) => c.name === 'B')?.id);
      });
      cy.visit('/cursos');
      cy.get('a[aria-label="Editar 1º Primaria"]').click();
      cy.wait('@listProfessors');

      tutorSelect(1).select('Luis Ruiz · clase B');
      tutorSelect(2).select('Ana García · clase A');
      saveCourse().click();

      cy.location('pathname').should('equal', '/cursos');
      tutorsCell('1º Primaria').should('have.text', 'A: Luis Ruiz, B: Ana García');
    });

    it('warns and marks the row when the professor becomes tutor of another course before saving', () => {
      registerViaApi(uniqueAdmin());
      let otherCourse: ApiCourse | undefined;
      createCourseViaApi('2º Primaria', ['C'], (course) => {
        otherCourse = course;
      });
      createCourseViaApi('1º Primaria', ['A', 'B']);
      createProfessorViaApi('Luis', 'Ruiz');
      cy.visit('/cursos');
      cy.get('a[aria-label="Editar 1º Primaria"]').click();
      cy.wait('@listProfessors');
      tutorSelect(2).select('Luis Ruiz');
      withProfessorId('Luis', (luisId) => {
        setTutorViaApi(otherCourse as ApiCourse, 'C', luisId);
      });

      saveCourse().click();

      cy.contains('[role="alert"]', es.courses.form.errors.professorAlreadyTutor).should(
        'be.visible',
      );
      cy.contains(es.courses.form.errors.tutorId.ALREADY_TUTOR).should('be.visible');
      tutorSelect(2).should('have.focus').and('have.attr', 'aria-invalid', 'true');
      cy.location('pathname').should('match', /\/cursos\/[^/]+\/editar$/);
    });

    it('shows the edition on a 360 px screen without horizontal scrolling', () => {
      registerViaApi(uniqueAdmin());
      createCourseViaApi('1º Primaria', ['A', 'B'], (course) => {
        createProfessorViaApi('Ana', 'García', course.classes.find((c) => c.name === 'A')?.id);
        createProfessorViaApi('Luis', 'Ruiz');
      });
      cy.viewport(360, 740);
      cy.visit('/cursos');
      cy.get('a[aria-label="Editar 1º Primaria"]').click();
      cy.wait('@listProfessors');

      tutorSelect(1).should('be.visible').find('option:selected').should('contain', 'Ana García');
      tutorSelect(2).should('be.visible');
      cy.document().then((document) => {
        expect(document.documentElement.scrollWidth).to.be.at.most(
          document.documentElement.clientWidth,
        );
      });
    });
  });

  it('validates before sending: shows the errors, focuses the first field and sends nothing', () => {
    registerViaApi(uniqueAdmin());
    cy.visit('/profesores/nuevo');
    firstNameField().should('be.visible');

    saveButton().click();

    cy.contains(form.errors.firstName.REQUIRED).should('be.visible');
    cy.contains(form.errors.lastName.REQUIRED).should('be.visible');
    firstNameField().should('have.focus').and('have.attr', 'aria-invalid', 'true');
    cy.get('@createProfessor.all').should('have.length', 0);
    cy.location('pathname').should('equal', '/profesores/nuevo');
  });

  it('shows the error in the class field, and keeps what was typed, when someone else gives that class a tutor first', () => {
    registerViaApi(uniqueAdmin());
    let classId = '';
    createCourseViaApi('1º Primaria', ['A', 'B'], (course) => {
      classId = course.classes.find((schoolClass) => schoolClass.name === 'A')?.id ?? '';
    });
    cy.visit('/profesores/nuevo');
    cy.wait('@listCourses');
    classField().should('be.enabled');
    firstNameField().type('Ana');
    lastNameField().type('García');
    classField().select('A');
    cy.then(() => {
      createProfessorViaApi('Luis', 'Ruiz', classId);
    });

    saveButton().click();

    cy.wait('@createProfessor').its('response.statusCode').should('equal', 409);
    cy.contains(form.errors.classId.alreadyHasTutor).should('be.visible');
    classField().should('have.focus').and('have.attr', 'aria-invalid', 'true');
    firstNameField().should('have.value', 'Ana');
    cy.location('pathname').should('equal', '/profesores/nuevo');
  });

  it('leaves the professor without a class when the course of their class is deleted', () => {
    registerViaApi(uniqueAdmin());
    createCourseViaApi('1º Primaria', ['A'], (course) => {
      createProfessorViaApi('Ana', 'García', course.classes[0]?.id);
    });
    cy.visit('/profesores');
    professorRow('García, Ana').should('contain', 'Tutor de 1º Primaria A');

    cy.visit('/cursos');
    cy.get('button[aria-label="Borrar 1º Primaria"]').click();
    cy.get('[role="dialog"]').contains('button', es.courses.delete.confirm).click();
    cy.contains(es.courses.empty).should('be.visible');

    cy.visit('/profesores');
    professorRow('García, Ana').should('contain', es.professors.noTutorship);
  });

  it('lets a member create a professor', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    const memberEmail = admin.email.replace('profesores.', 'miembro.');
    cy.task('createUser', {
      schoolEmail: admin.email,
      email: memberEmail,
      password: PASSWORD,
      role: 'MEMBER',
    });
    cy.clearCookies();
    cy.visit('/login');
    cy.get('#login-email').type(memberEmail);
    cy.get('#login-password').type(PASSWORD);
    cy.get('button[type="submit"]').click();
    cy.location('pathname').should('equal', '/onboarding');
    cy.contains('[aria-label="' + es.header.navigation + '"] a', es.header.users).should(
      'not.exist',
    );

    professorsLink().click();
    cy.contains('a', es.professors.create).click();
    firstNameField().type('Eva');
    lastNameField().type('Gil');
    saveButton().click();

    cy.wait('@createProfessor').its('response.statusCode').should('equal', 201);
    professorRow('Gil, Eva').should('contain', es.professors.noTutorship);
  });

  it('shows a table on a wide screen and cards on a 360 px screen, without horizontal scrolling', () => {
    registerViaApi(uniqueAdmin());
    createProfessorViaApi('Ana', 'García');
    createProfessorViaApi('Luis', 'Ruiz');
    cy.visit('/profesores');
    cy.get('table').should('be.visible');
    cy.get('main ul li').should('not.exist');

    cy.viewport(360, 740);
    cy.visit('/profesores');

    cy.get('table').should('not.exist');
    cy.get('main ul li').should('have.length', 2);
    cy.contains('main li h3', 'García, Ana')
      .closest('li')
      .should('contain', es.professors.noTutorship);
    cy.document().then((document) => {
      expect(document.documentElement.scrollWidth).to.be.at.most(
        document.documentElement.clientWidth,
      );
    });
  });

  describe('list page layout (US-UI-LISTS_b)', () => {
    const noHorizontalScroll = () =>
      cy.document().then((document) => {
        expect(document.documentElement.scrollWidth).to.be.at.most(
          document.documentElement.clientWidth,
        );
      });

    it('shows the block with its counter and a table that fits at 1280 px with a long name, a tutorship and the three actions', () => {
      registerViaApi(uniqueAdmin());
      createCourseViaApi('1º Primaria', ['A'], (course) => {
        createProfessorViaApi(
          'María del Carmen de la Santísima Trinidad',
          'Fernández-Villaverde de la Torre',
          course.classes[0]?.id,
        );
      });
      createProfessorViaApi('Ana', 'García');
      cy.viewport(1280, 800);
      cy.visit('/profesores');

      cy.get('section[aria-labelledby="professors-list-title"]').within(() => {
        cy.contains('h2', es.professors.listTitle).should('be.visible');
        total().should('have.text', '2 profesores');
        cy.get('table').should('be.visible');
        cy.get('[role="searchbox"], input[type="search"]').should('be.visible');
      });
      cy.get('.table-responsive').should('not.exist');
      cy.get('table').then(($table) => {
        const block = $table.closest('section')[0] as HTMLElement;
        expect($table[0]?.getBoundingClientRect().right).to.be.at.most(
          block.getBoundingClientRect().right + 1,
        );
      });
      noHorizontalScroll();
    });
  });

  describe('pagination of the list', () => {
    const LONG_LAST_NAME = `Larguisimo${'o'.repeat(80)}`;
    const pagination = es.professors.pagination;
    const noHorizontalScroll = () =>
      cy.document().then((document) => {
        expect(document.documentElement.scrollWidth).to.be.at.most(
          document.documentElement.clientWidth,
        );
      });

    /** 25 profesores por la API: el 07 es tutor de la clase A y el último, de apellido larguísimo, queda en la segunda página. */
    function create25Professors() {
      registerViaApi(uniqueAdmin());
      createCourseViaApi('1º Primaria', ['A'], (course) => {
        const classId = course.classes[0]?.id;
        withAccessToken((accessToken) => {
          const professors = Array.from({ length: 24 }, (_, index) => {
            const label = String(index + 1).padStart(2, '0');
            return {
              firstName: `Nombre${label}`,
              lastName: `Apellido${label}`,
              ...(label === '07' && { classId }),
            };
          });
          for (const professor of [
            ...professors,
            { firstName: 'Pilar', lastName: LONG_LAST_NAME },
          ]) {
            cy.request({
              method: 'POST',
              url: '/api/professors',
              headers: { Authorization: `Bearer ${accessToken}` },
              body: professor,
            })
              .its('status')
              .should('equal', 201);
          }
        });
      });
    }

    it('shows the total, 20 per page and the tutorship, and goes through the pages with the keyboard focus on the buttons', () => {
      create25Professors();
      cy.visit('/profesores');

      total().should('have.text', '25 profesores');
      cy.get('tbody tr').should('have.length', 20);
      cy.contains('tbody tr', 'Apellido07, Nombre07').should('contain', 'Tutor de 1º Primaria A');
      cy.contains('tbody tr', 'Apellido01, Nombre01').should('contain', es.professors.noTutorship);
      cy.get(`nav[aria-label="${pagination}"]`).should('be.visible');
      cy.contains('Página 1 de 2').should('be.visible');
      cy.contains('button', es.pagination.previous).should('be.disabled');

      cy.contains('button', es.pagination.next).click();

      cy.get('tbody tr').should('have.length', 5);
      cy.contains('Página 2 de 2').should('be.visible');
      cy.contains('button', es.pagination.next).should('be.disabled');
      cy.contains('button', es.pagination.previous).should('have.focus');
      cy.contains('tbody th', 'Apellido24, Nombre24').should('exist');

      cy.contains('button', es.pagination.previous).click();

      cy.get('tbody tr').should('have.length', 20);
      cy.contains('Página 1 de 2').should('be.visible');
      cy.contains('button', es.pagination.next).should('have.focus');
    });

    it('shows 20 cards per page on a 360 px screen, with the pagination and a very long name, without horizontal scrolling', () => {
      create25Professors();
      cy.viewport(360, 740);
      cy.visit('/profesores');

      cy.get('main ul li').should('have.length', 20);
      cy.get(`nav[aria-label="${pagination}"]`).should('be.visible');
      noHorizontalScroll();

      cy.contains('button', es.pagination.next).click();

      cy.get('main ul li').should('have.length', 5);
      cy.contains('main li h3', LONG_LAST_NAME).should('be.visible');
      noHorizontalScroll();
    });

    it('shows no pagination with 20 professors or fewer', () => {
      registerViaApi(uniqueAdmin());
      createProfessorViaApi('Ana', 'García');
      cy.visit('/profesores');

      total().should('have.text', '1 profesor');
      cy.get(`nav[aria-label="${pagination}"]`).should('not.exist');
    });
  });

  describe('search of the list', () => {
    const search = es.professors.search;
    const searchField = () => cy.get('#professor-search');
    const noHorizontalScroll = () =>
      cy.document().then((document) => {
        expect(document.documentElement.scrollWidth).to.be.at.most(
          document.documentElement.clientWidth,
        );
      });

    /** Crea varios profesores por la API con un solo token. */
    function createProfessorsViaApi(professors: { firstName: string; lastName: string }[]) {
      withAccessToken((accessToken) => {
        for (const professor of professors) {
          cy.request({
            method: 'POST',
            url: '/api/professors',
            headers: { Authorization: `Bearer ${accessToken}` },
            body: professor,
          })
            .its('status')
            .should('equal', 201);
        }
      });
    }

    it('finds without accents and with several words in any order, says when nothing matches, and clears giving the focus back', () => {
      registerViaApi(uniqueAdmin());
      createProfessorsViaApi([
        { firstName: 'José María', lastName: 'García-López' },
        { firstName: 'Ana', lastName: 'García' },
        { firstName: 'Luis', lastName: 'Pérez' },
      ]);
      cy.visit('/profesores');
      total().should('have.text', '3 profesores');

      searchField().type('garcia jose');

      cy.get('tbody tr').should('have.length', 1).and('contain', 'García-López, José María');
      cy.get('[data-testid="professors-count"]')
        .should('have.attr', 'role', 'status')
        .and('have.text', 'Mostrando 1 de 3 profesores');

      searchField().clear();
      searchField().type('perez luis');
      cy.get('tbody tr').should('have.length', 1).and('contain', 'Pérez, Luis');

      searchField().clear();
      searchField().type('zzz');

      cy.get('tbody tr').should('not.exist');
      cy.get('[data-testid="professors-count"]').should(
        'have.text',
        search.noResults.replace('{{query}}', 'zzz'),
      );
      cy.contains('button', search.clear).click();

      cy.get('tbody tr').should('have.length', 3);
      searchField().should('have.value', '').and('have.focus');
      cy.get('[data-testid="professors-count"]').should('not.exist');
      total().should('have.text', '3 profesores');
    });

    it('goes back to the first page when the search changes while on the second one', () => {
      registerViaApi(uniqueAdmin());
      createProfessorsViaApi([
        ...Array.from({ length: 25 }, (_, index) => ({
          firstName: `Nombre${String(index + 1).padStart(2, '0')}`,
          lastName: 'Martín',
        })),
        ...Array.from({ length: 5 }, (_, index) => ({
          firstName: `Otro${String(index + 1)}`,
          lastName: 'Zapata',
        })),
      ]);
      cy.visit('/profesores');
      cy.contains('button', es.pagination.next).click();
      cy.contains('Página 2 de 2').should('be.visible');
      cy.get('tbody tr').should('have.length', 10);

      searchField().type('martin');

      cy.contains('Página 1 de 2').should('be.visible');
      cy.get('tbody tr').should('have.length', 20);
      cy.get('[data-testid="professors-count"]').should(
        'have.text',
        'Mostrando 25 de 30 profesores',
      );

      searchField().clear();
      searchField().type('zapata');

      cy.get('tbody tr').should('have.length', 5);
      cy.get(`nav[aria-label="${es.professors.pagination}"]`).should('not.exist');
    });

    it('shows the search on a 360 px screen without horizontal scrolling', () => {
      registerViaApi(uniqueAdmin());
      createProfessorsViaApi([
        { firstName: 'Ana', lastName: 'García' },
        { firstName: 'Luis', lastName: 'Pérez' },
      ]);
      cy.viewport(360, 740);
      cy.visit('/profesores');

      searchField().type('garcia');

      cy.get('main ul li').should('have.length', 1);
      noHorizontalScroll();
      searchField().clear();
      searchField().type('zzz');
      cy.get('main ul li').should('not.exist');
      cy.contains('button', search.clear).should('be.visible');
      noHorizontalScroll();
    });
  });

  describe('editing a professor', () => {
    const edit = es.professors;
    const editLink = (name: string) => cy.get(`a[aria-label="Editar ${name}"]`);
    const noHorizontalScroll = () =>
      cy.document().then((document) => {
        expect(document.documentElement.scrollWidth).to.be.at.most(
          document.documentElement.clientWidth,
        );
      });
    const saveEdition = () => cy.contains('button', edit.form.save);

    /** Un curso con las clases dadas y, en la primera, un profesor tutor. */
    function courseWithTutor(
      courseName: string,
      classNames: string[],
      tutor: { firstName: string; lastName: string },
    ) {
      createCourseViaApi(courseName, classNames, (course) => {
        createProfessorViaApi(tutor.firstName, tutor.lastName, course.classes[0]?.id);
      });
    }

    it('edits the name and the position and goes back to the list with the notice', () => {
      registerViaApi(uniqueAdmin());
      createProfessorViaApi('Ana', 'García');
      cy.visit('/profesores');

      editLink('García, Ana').click();

      cy.location('pathname').should('match', /\/profesores\/[^/]+\/editar$/);
      firstNameField().should('have.value', 'Ana');
      saveEdition().should('be.disabled');
      firstNameField().clear();
      firstNameField().type('Ana María');
      positionField().select(edit.positions.DIRECTOR);
      saveEdition().click();

      cy.location('pathname').should('equal', '/profesores');
      cy.contains('[role="status"]', edit.updated.replace('{{name}}', 'Ana María García')).should(
        'be.visible',
      );
      professorRow('García, Ana María').should('not.contain', edit.positions.DIRECTOR);
      cy.contains('tbody th[scope="row"] a', 'García, Ana María').click();
      cy.location('pathname').should('match', /\/profesores\/[^/]+\/editar$/);
      positionField().find('option:selected').should('have.text', edit.positions.DIRECTOR);
    });

    it('opens the edition when the name is pressed, on a wide and on a narrow screen', () => {
      registerViaApi(uniqueAdmin());
      createProfessorViaApi('Ana', 'García');
      cy.visit('/profesores');

      cy.contains('tbody th[scope="row"] a', 'García, Ana')
        .should('have.css', 'text-decoration-line', 'underline')
        .click();
      cy.location('pathname').should('match', /\/profesores\/[^/]+\/editar$/);
      firstNameField().should('have.value', 'Ana');

      cy.viewport(360, 740);
      cy.visit('/profesores');
      cy.contains('main li h3 a', 'García, Ana').click();
      cy.location('pathname').should('match', /\/profesores\/[^/]+\/editar$/);
      firstNameField().should('have.value', 'Ana');
    });

    it('moves the tutorship to a free class and shows it in the list and in "Tutores"', () => {
      registerViaApi(uniqueAdmin());
      courseWithTutor('1º Primaria', ['A', 'B'], { firstName: 'Ana', lastName: 'García' });
      cy.visit('/profesores');
      professorRow('García, Ana').should('contain', 'Tutor de 1º Primaria A');

      editLink('García, Ana').click();
      cy.wait('@listCourses');
      classField().find('option:selected').should('have.text', 'A');
      classField().select('B');
      saveEdition().click();

      cy.location('pathname').should('equal', '/profesores');
      professorRow('García, Ana').should('contain', 'Tutor de 1º Primaria B');
      cy.contains('[aria-label="' + es.header.navigation + '"] a', es.header.courses).click();
      cy.contains('tbody th[scope="row"]', '1º Primaria')
        .parent('tr')
        .find('td')
        .eq(1)
        .should('have.text', 'B: Ana García');
    });

    it('removes the tutorship with "Sin clase"', () => {
      registerViaApi(uniqueAdmin());
      courseWithTutor('1º Primaria', ['A'], { firstName: 'Ana', lastName: 'García' });
      cy.visit('/profesores');

      editLink('García, Ana').click();
      cy.wait('@listCourses');
      classField().select(edit.form.classNone);
      saveEdition().click();

      cy.location('pathname').should('equal', '/profesores');
      professorRow('García, Ana').should('contain', edit.noTutorship);
    });

    it('takes the class of another professor, with the notice before saving and after, and frees the old one', () => {
      registerViaApi(uniqueAdmin());
      courseWithTutor('1º Primaria', ['A'], { firstName: 'Ana', lastName: 'García' });
      courseWithTutor('2º Primaria', ['A'], { firstName: 'Luis', lastName: 'Pérez' });
      cy.visit('/profesores');

      editLink('García, Ana').click();
      cy.wait('@listCourses');
      classField().select('A · tutor: Luis Pérez');
      cy.contains(
        edit.edit.replaceNotice
          .replace('{{tutor}}', 'Luis Pérez')
          .replace('{{course}}', '2º Primaria')
          .replace('{{className}}', 'A'),
      ).should('be.visible');
      saveEdition().click();

      cy.location('pathname').should('equal', '/profesores');
      cy.contains(
        '[role="status"]',
        edit.updatedReplacing.replace('{{name}}', 'Ana García').replace('{{tutor}}', 'Luis Pérez'),
      ).should('be.visible');
      professorRow('García, Ana').should('contain', 'Tutor de 2º Primaria A');
      professorRow('Pérez, Luis').should('contain', edit.noTutorship);
      cy.contains('[aria-label="' + es.header.navigation + '"] a', es.header.courses).click();
      cy.contains('tbody th[scope="row"]', '1º Primaria')
        .parent('tr')
        .find('td')
        .eq(1)
        .should('have.text', es.courses.noTutor);
    });

    it('shows that the professor is not available for an id that does not exist', () => {
      registerViaApi(uniqueAdmin());

      cy.visit('/profesores/0192f5a0-0000-7000-8000-0000000000aa/editar');

      cy.contains(edit.edit.notFound).should('be.visible');
      cy.contains('a', edit.title).should('have.attr', 'href', '/profesores');
    });

    it('shows the edition on a 360 px screen without horizontal scrolling, also with the notice', () => {
      registerViaApi(uniqueAdmin());
      courseWithTutor('1º Primaria', ['A'], { firstName: 'Ana', lastName: 'García' });
      courseWithTutor('2º Primaria', ['A'], { firstName: 'Luis', lastName: 'Pérez' });
      cy.viewport(360, 740);
      cy.visit('/profesores');

      cy.get('main li')
        .contains('h3', 'García, Ana')
        .closest('li')
        .contains('a', edit.editLink)
        .click();
      cy.wait('@listCourses');
      classField().select('A · tutor: Luis Pérez');
      cy.contains(/dejará de ser tutor de 2º Primaria A/).should('be.visible');

      noHorizontalScroll();
    });
  });

  describe('deleting a professor', () => {
    const texts = es.professors.delete;
    const deleteButton = (name: string) => cy.get(`button[aria-label="Borrar ${name}"]`);
    const dialog = () => cy.get('[role="dialog"]');
    const confirmDeletion = () => {
      dialog().contains('button', texts.confirm).should('be.enabled');
      dialog().contains('button', texts.confirm).click();
    };
    const noHorizontalScroll = () =>
      cy.document().then((document) => {
        expect(document.documentElement.scrollWidth).to.be.at.most(
          document.documentElement.clientWidth,
        );
      });

    /** Borra un profesor por la API, como haría otra persona a la vez. */
    function deleteProfessorViaApi(firstName: string) {
      withProfessorId(firstName, (professorId) => {
        withAccessToken((accessToken) => {
          cy.request({
            method: 'DELETE',
            url: `/api/professors/${professorId}`,
            headers: { Authorization: `Bearer ${accessToken}` },
          })
            .its('status')
            .should('equal', 200);
        });
      });
    }

    it('deletes a professor with no class, says it, and moves the focus to the title', () => {
      registerViaApi(uniqueAdmin());
      createProfessorViaApi('Ana', 'García');
      createProfessorViaApi('Luis', 'Pérez');
      cy.visit('/profesores');

      deleteButton('García, Ana').click();

      dialog().should('contain', 'Ana García');
      dialog().should('contain', texts.warning);
      dialog().should('not.contain', 'quedará sin tutor');
      confirmDeletion();
      cy.contains('[role="status"]', texts.deleted.replace('{{name}}', 'Ana García')).should(
        'be.visible',
      );
      cy.get('[role="dialog"]').should('not.exist');
      cy.contains('tbody th[scope="row"]', 'García, Ana').should('not.exist');
      professorRow('Pérez, Luis').should('be.visible');
      cy.get('h1').should('have.focus');
    });

    it('warns of the class that is left without tutor, says it after deleting, and shows it in "Cursos"', () => {
      registerViaApi(uniqueAdmin());
      createCourseViaApi('1º Primaria', ['A', 'B'], (course) => {
        createProfessorViaApi('Ana', 'García', course.classes[0]?.id);
        createProfessorViaApi('Luis', 'Pérez', course.classes[1]?.id);
      });
      cy.visit('/profesores');

      deleteButton('García, Ana').click();

      dialog().should('contain', 'Tutoriza 1º Primaria A: la clase quedará sin tutor.');
      confirmDeletion();
      cy.contains(
        '[role="status"]',
        texts.deletedFreeing
          .replace('{{name}}', 'Ana García')
          .replace('{{course}}', '1º Primaria')
          .replace('{{className}}', 'A'),
      ).should('be.visible');
      professorRow('Pérez, Luis').should('contain', 'Tutor de 1º Primaria B');
      cy.contains('[aria-label="' + es.header.navigation + '"] a', es.header.courses).click();
      cy.contains('tbody th[scope="row"]', '1º Primaria')
        .parent('tr')
        .find('td')
        .eq(1)
        .should('have.text', 'B: Luis Pérez');
    });

    it('cancels with Escape, deletes nothing and gives the focus back to the button', () => {
      registerViaApi(uniqueAdmin());
      createProfessorViaApi('Ana', 'García');
      cy.visit('/profesores');
      deleteButton('García, Ana').click();
      dialog().contains('button', texts.confirm).should('be.enabled');

      cy.get('body').type('{esc}');

      cy.get('[role="dialog"]').should('not.exist');
      deleteButton('García, Ana').should('have.focus');
      professorRow('García, Ana').should('be.visible');
    });

    it('says the professor no longer exists when someone else deletes them before confirming', () => {
      registerViaApi(uniqueAdmin());
      createProfessorViaApi('Ana', 'García');
      createProfessorViaApi('Luis', 'Pérez');
      cy.visit('/profesores');
      deleteButton('García, Ana').click();
      dialog().contains('button', texts.confirm).should('be.enabled');
      deleteProfessorViaApi('Ana');

      confirmDeletion();

      cy.contains('[role="status"]', texts.gone).should('be.visible');
      cy.get('[role="dialog"]').should('not.exist');
      cy.contains('tbody th[scope="row"]', 'García, Ana').should('not.exist');
      professorRow('Pérez, Luis').should('be.visible');
    });

    it('keeps the search and says nothing matches when its only result is deleted', () => {
      registerViaApi(uniqueAdmin());
      createProfessorViaApi('Ana', 'García');
      createProfessorViaApi('Luis', 'Pérez');
      cy.visit('/profesores');
      cy.get('#professor-search').type('luis');
      cy.get('tbody tr').should('have.length', 1);

      deleteButton('Pérez, Luis').click();
      confirmDeletion();

      cy.contains('[role="status"]', texts.deleted.replace('{{name}}', 'Luis Pérez')).should(
        'be.visible',
      );
      cy.get('[data-testid="professors-count"]').should(
        'contain',
        es.professors.search.noResults.replace('{{query}}', 'luis'),
      );
      cy.get('#professor-search').should('have.value', 'luis');
    });

    it('deletes from the cards of a 360 px screen, with the dialog open and no horizontal scrolling', () => {
      registerViaApi(uniqueAdmin());
      createCourseViaApi('1º Primaria', ['A'], (course) => {
        createProfessorViaApi('Ana', 'García', course.classes[0]?.id);
      });
      cy.viewport(360, 740);
      cy.visit('/profesores');

      cy.get('main li')
        .contains('h3', 'García, Ana')
        .closest('li')
        .contains('button', es.professors.deleteButton)
        .click();

      dialog().should('be.visible');
      dialog().should('contain', 'Tutoriza 1º Primaria A: la clase quedará sin tutor.');
      noHorizontalScroll();
      confirmDeletion();
      cy.contains('[role="status"]', 'Ana García').should('be.visible');
      cy.get('main li').should('not.exist');
      noHorizontalScroll();
    });
  });

  it('sends a visitor without a session to the login', () => {
    cy.visit('/profesores');

    cy.location('pathname').should('equal', '/login');
  });
});
