import es from '../../src/i18n/es.json';

const PASSWORD = 'Secreta123!';

/** Cada ejecución del E2E parte de una base vacía; los datos únicos evitan choques entre tests. */
const runId = Date.now();
let sequence = 0;
function uniqueAdmin() {
  sequence += 1;
  const id = `${runId}s${sequence}`;
  return {
    schoolName: `Colegio Alumnos ${id}`,
    email: `alumnos.${id}@example.com`,
    password: PASSWORD,
    municipalityCode: '46250',
    firstName: 'José María',
    lastName: 'García-López',
  };
}
type TestAdmin = ReturnType<typeof uniqueAdmin>;

/** El email del último administrador dado de alta: las tareas que preparan datos lo usan para dar con su colegio. */
let schoolEmail = '';

/** Alta directa por la API: deja la sesión del administrador en el navegador. */
function registerViaApi(admin: TestAdmin) {
  schoolEmail = admin.email;
  return cy.request({
    method: 'POST',
    url: '/api/auth/register',
    body: { ...admin, privacyPolicyAccepted: true, captcha: { version: 'v3', token: 'e2e' } },
  });
}

const form = es.students.form;
const firstNameField = () => cy.get('#student-firstName');
const lastNameField = () => cy.get('#student-lastName');
const courseField = () => cy.get('#student-courseId');
const classField = () => cy.get('#student-classId');
const saveButton = () => cy.contains('button', form.save);
const studentsLink = () =>
  cy.contains('[aria-label="' + es.header.navigation + '"] a', es.header.students);

/** Fila del alumno en la tabla del listado (desde 768 px). */
const studentRow = (name: string) => cy.contains('tbody th[scope="row"]', name).parent('tr');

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

interface ApiMealType {
  id: string;
  name: string;
}

/** Da de alta un tipo de comida del catálogo por la API y da el tipo creado. */
function createMealTypeViaApi(name: string, use?: (mealType: ApiMealType) => void) {
  withAccessToken((accessToken) => {
    cy.request({
      method: 'POST',
      url: '/api/meal-types',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: { name },
    }).then((response) => {
      expect(response.status).to.equal(201);
      use?.((response.body as { data: { mealType: ApiMealType } }).data.mealType);
    });
  });
}

/** Marca como predeterminado el tipo de comida con ese nombre, por la API. */
function markDefaultMealTypeViaApi(mealType: { id: string }) {
  withAccessToken((accessToken) => {
    cy.request({
      method: 'PATCH',
      url: `/api/meal-types/${mealType.id}`,
      headers: { Authorization: `Bearer ${accessToken}` },
      body: { isDefault: true },
    })
      .its('status')
      .should('equal', 200);
  });
}

/** Crea un miembro del colegio y deja su sesión en el navegador. */
function loginAsMember(admin: TestAdmin) {
  const email = admin.email.replace('alumnos.', 'miembro.');
  cy.task('createUser', { schoolEmail: admin.email, email, password: PASSWORD, role: 'MEMBER' });
  cy.request({
    method: 'POST',
    url: '/api/auth/login',
    headers: { Origin: 'http://localhost:4173' },
    body: { email, password: PASSWORD, captcha: { version: 'v3', token: 'e2e' } },
  });
}

/** Borra un curso por la API, como haría otra persona a la vez. */
function deleteCourseViaApi(courseId: string) {
  withAccessToken((accessToken) => {
    cy.request({
      method: 'DELETE',
      url: `/api/courses/${courseId}`,
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .its('status')
      .should('equal', 200);
  });
}

interface NewStudentBody {
  firstName: string;
  lastName: string;
  courseId: string;
  classId?: string;
  cafeteria: boolean;
  scholarship?: boolean;
  mealTypeId?: string;
  observations?: string;
}

/**
 * Crea un alumno por la API con la sesión del navegador. Un alumno con comedor y sin tipo de comida (anterior a
 * US-CONFIG-MEALS_f, que la aplicación ya no deja crear) lo da la tarea `createLegacyStudent`.
 */
function createStudentViaApi(body: NewStudentBody) {
  if (body.cafeteria && body.mealTypeId === undefined) {
    cy.task('createLegacyStudent', {
      schoolEmail,
      courseId: body.courseId,
      classId: body.classId ?? null,
      firstName: body.firstName,
      lastName: body.lastName,
      scholarship: body.scholarship ?? false,
      observations: body.observations ?? null,
    });
    return;
  }
  withAccessToken((accessToken) => {
    cy.request({
      method: 'POST',
      url: '/api/students',
      headers: { Authorization: `Bearer ${accessToken}` },
      body,
    })
      .its('status')
      .should('equal', 201);
  });
}

/** Lo que de la respuesta de un alumno interesa a estos tests. */
interface StudentResponseBody {
  data: { student: { mealType: { name: string } | null } };
}
interface SentStudentBody {
  cafeteria?: boolean;
  mealTypeId?: string | null;
}

describe('the meal type of a student (US-CONFIG-MEALS_c)', () => {
  const editLink = (name: string) => cy.get(`[aria-label="Editar ${name}"]`);
  const mealTypeField = () => cy.get('#student-mealTypeId');
  const cafeteriaYes = () => cy.contains('label', form.cafeteriaYes);
  const cafeteriaNo = () => cy.contains('label', /^No$/);

  beforeEach(() => {
    cy.intercept('POST', '/api/students').as('createStudent');
    cy.intercept('PUT', '/api/students/*').as('updateStudent');
    cy.intercept('GET', '/api/students/*').as('getStudent');
    cy.intercept('GET', '/api/courses').as('listCourses');
    cy.intercept('GET', '/api/meal-types').as('listMealTypes');
  });

  const noHorizontalScroll = () =>
    cy.document().then((document) => {
      expect(document.documentElement.scrollWidth).to.be.at.most(
        document.documentElement.clientWidth,
      );
    });

  /** Rellena lo mínimo del alta de un alumno con comedor, sin tocar el tipo de comida. */
  function fillNewStudent(name: string) {
    firstNameField().type(name);
    lastNameField().type('García');
    courseField().should('be.enabled');
    courseField().select('1º Primaria');
    cafeteriaYes().click();
    cy.contains('label', form.scholarship).click();
  }

  it('lets an administrator choose a meal type of the catalog, change it, remove it and get it back', () => {
    registerViaApi(uniqueAdmin());
    createMealTypeViaApi('Vegetariana');
    createMealTypeViaApi('Sin gluten');
    createCourseViaApi('1º Primaria', ['A']);
    cy.visit('/alumnos/nuevo');
    cy.wait(['@listCourses', '@listMealTypes']);

    fillNewStudent('Juan');
    mealTypeField().should('be.enabled').and('have.value', '');
    mealTypeField()
      .find('option')
      .then(($options) => {
        expect([...$options].map((option) => option.textContent)).to.deep.equal([
          form.mealTypeNone,
          'Sin gluten',
          'Vegetariana',
        ]);
      });
    mealTypeField().select('Sin gluten');
    saveButton().click();

    cy.wait('@createStudent').then(({ request, response }) => {
      expect(response?.statusCode).to.equal(201);
      expect((request.body as SentStudentBody).mealTypeId).to.be.a('string');
      expect((response?.body as StudentResponseBody).data.student.mealType).to.include({
        name: 'Sin gluten',
      });
    });
    cy.location('pathname').should('equal', '/alumnos');
    cy.contains('Sin gluten').should('not.exist');

    editLink('García, Juan').click();
    cy.wait(['@getStudent', '@listMealTypes']);
    mealTypeField().should('be.enabled');
    mealTypeField().find('option:selected').should('have.text', 'Sin gluten');
    saveButton().should('be.disabled');

    mealTypeField().select('Vegetariana');
    saveButton().should('be.enabled').click();
    cy.wait('@updateStudent').its('response.statusCode').should('equal', 200);

    editLink('García, Juan').click();
    mealTypeField().should('be.enabled');
    mealTypeField().find('option:selected').should('have.text', 'Vegetariana');
    // Con comedor el tipo es obligatorio (US-CONFIG-MEALS_f): para quitarlo, el alumno pasa a «No».
    cafeteriaNo().click();
    mealTypeField().select(form.mealTypeNone);
    saveButton().should('be.enabled').click();
    cy.wait('@updateStudent').then(({ request, response }) => {
      expect(response?.statusCode).to.equal(200);
      expect((request.body as SentStudentBody).mealTypeId).to.equal(null);
      expect((response?.body as StudentResponseBody).data.student.mealType).to.equal(null);
    });

    editLink('García, Juan').click();
    mealTypeField().should('be.enabled').and('have.value', '');
  });

  it('keeps the meal type, visible and saved, when the answer about the cafeteria goes to "No" and back to "Yes"', () => {
    registerViaApi(uniqueAdmin());
    createMealTypeViaApi('Vegetariana', (mealType) => {
      createCourseViaApi('1º Primaria', ['A'], (course) => {
        createStudentViaApi({
          firstName: 'Juan',
          lastName: 'García',
          courseId: course.id,
          cafeteria: true,
          scholarship: false,
          mealTypeId: mealType.id,
        });
      });
    });
    cy.visit('/alumnos');
    editLink('García, Juan').click();
    cy.wait(['@getStudent', '@listMealTypes']);
    mealTypeField().should('be.enabled');

    cafeteriaNo().click();
    mealTypeField().find('option:selected').should('have.text', 'Vegetariana');
    saveButton().should('be.enabled').click();
    cy.wait('@updateStudent').then(({ request, response }) => {
      expect(response?.statusCode).to.equal(200);
      expect((request.body as SentStudentBody).mealTypeId).to.be.a('string');
    });

    editLink('García, Juan').click();
    cy.get('input#student-cafeteria-no').should('be.checked');
    mealTypeField().find('option:selected').should('have.text', 'Vegetariana');
    cafeteriaYes().click();
    mealTypeField().find('option:selected').should('have.text', 'Vegetariana');
  });

  it('explains where to add the meal types, with a link to the settings for an administrator', () => {
    registerViaApi(uniqueAdmin());
    createCourseViaApi('1º Primaria', ['A']);
    cy.visit('/alumnos/nuevo');
    cy.wait(['@listCourses', '@listMealTypes']);

    cafeteriaYes().click();

    mealTypeField().find('option').should('have.length', 1).and('have.text', form.mealTypeNone);
    cy.contains('a', 'Configuración').should('have.attr', 'href', '/configuracion');
    cy.contains('Los tipos de comida los da de alta un administrador en').should('be.visible');
    cy.contains('a', 'Configuración').click();
    cy.location('pathname').should('equal', '/configuracion');
  });

  it('gives a member the same select with the same meal types, and no link to the settings', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    createMealTypeViaApi('Vegetariana');
    createCourseViaApi('1º Primaria', ['A']);
    loginAsMember(admin);
    cy.visit('/alumnos/nuevo');
    cy.wait(['@listCourses', '@listMealTypes']).then(([, mealTypes]) => {
      expect(mealTypes.response?.statusCode).to.equal(200);
    });

    cafeteriaYes().click();

    mealTypeField().should('be.enabled');
    mealTypeField().select('Vegetariana');
    mealTypeField().find('option:selected').should('have.text', 'Vegetariana');
  });

  it('tells a member that there are no meal types yet, without a link to the settings', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    createCourseViaApi('1º Primaria', ['A']);
    loginAsMember(admin);
    cy.visit('/alumnos/nuevo');
    cy.wait(['@listCourses', '@listMealTypes']);

    cafeteriaYes().click();

    cy.contains(form.mealTypesEmptyMember).should('be.visible');
    cy.get('main').contains('a', 'Configuración').should('not.exist');
  });

  it('keeps the meal type of the student, disabled, when the meal types cannot be loaded, and loads them on retry', () => {
    registerViaApi(uniqueAdmin());
    createMealTypeViaApi('Vegetariana', (mealType) => {
      createCourseViaApi('1º Primaria', ['A'], (course) => {
        createStudentViaApi({
          firstName: 'Juan',
          lastName: 'García',
          courseId: course.id,
          cafeteria: true,
          scholarship: false,
          mealTypeId: mealType.id,
        });
      });
    });
    cy.visit('/alumnos');
    cy.intercept('GET', '/api/meal-types', {
      statusCode: 503,
      body: { success: false, error: { code: 'DATABASE_UNAVAILABLE', message: 'No disponible' } },
    }).as('failedMealTypes');
    editLink('García, Juan').click();
    cy.wait(['@getStudent', '@failedMealTypes']);

    cy.contains('[role="alert"]', form.mealTypesLoadError).should('be.visible');
    mealTypeField().should('be.disabled');
    mealTypeField().find('option:selected').should('have.text', 'Vegetariana');
    firstNameField().type('ito');
    saveButton().should('be.enabled').click();
    cy.wait('@updateStudent').then(({ request, response }) => {
      expect(response?.statusCode).to.equal(200);
      expect((request.body as SentStudentBody).mealTypeId).to.be.a('string');
      expect((response?.body as StudentResponseBody).data.student.mealType).to.include({
        name: 'Vegetariana',
      });
    });

    editLink('García, Juanito').click();
    cy.wait('@getStudent');
    cy.contains('[role="alert"]', form.mealTypesLoadError).should('be.visible');
    cy.intercept('GET', '/api/meal-types', (request) => {
      request.continue();
    }).as('listMealTypesAgain');
    cy.contains('button', form.mealTypesRetry).click();
    cy.wait('@listMealTypesAgain');
    mealTypeField().should('be.enabled');
    mealTypeField().find('option:selected').should('have.text', 'Vegetariana');
  });

  it('answers 400 NOT_FOUND for a meal type that does not exist and ignores the free text of the old field', () => {
    registerViaApi(uniqueAdmin());
    createCourseViaApi('1º Primaria', ['A'], (course) => {
      withAccessToken((accessToken) => {
        const body = {
          firstName: 'Juan',
          lastName: 'García',
          courseId: course.id,
          cafeteria: true,
          scholarship: false,
        };
        cy.request({
          method: 'POST',
          url: '/api/students',
          headers: { Authorization: `Bearer ${accessToken}` },
          body: { ...body, mealTypeId: '0192f5a0-0000-7000-8000-0000000000ff' },
          failOnStatusCode: false,
        }).then((response) => {
          expect(response.status).to.equal(400);
          expect((response.body as { error: { details: unknown } }).error.details).to.deep.equal([
            { field: 'mealTypeId', code: 'NOT_FOUND' },
          ]);
        });
        cy.request({
          method: 'POST',
          url: '/api/students',
          headers: { Authorization: `Bearer ${accessToken}` },
          body: { ...body, cafeteria: false, foodType: 'Vegetariana' },
        }).then((response) => {
          expect(response.status).to.equal(201);
          expect((response.body as StudentResponseBody).data.student.mealType).to.equal(null);
        });
      });
    });
  });

  it('proposes the default meal type when «Sí» is chosen, and saves the student with it', () => {
    registerViaApi(uniqueAdmin());
    createMealTypeViaApi('Vegetariana');
    createMealTypeViaApi('Normal', (mealType) => {
      markDefaultMealTypeViaApi(mealType);
    });
    createCourseViaApi('1º Primaria', ['A']);
    cy.visit('/alumnos/nuevo');
    cy.wait(['@listCourses', '@listMealTypes']);
    firstNameField().type('Juan');
    lastNameField().type('García');
    courseField().should('be.enabled');
    courseField().select('1º Primaria');
    mealTypeField().should('have.value', '');

    cafeteriaYes().click();

    mealTypeField().find('option:selected').should('have.text', 'Normal');
    cy.contains('label', form.scholarship).click();
    saveButton().click();
    cy.wait('@createStudent').then(({ request, response }) => {
      expect(response?.statusCode).to.equal(201);
      expect((request.body as SentStudentBody).mealTypeId).to.be.a('string');
      expect((response?.body as StudentResponseBody).data.student.mealType).to.include({
        name: 'Normal',
      });
    });
  });

  it('keeps the meal type chosen with «No» and saves a student without cafeteria with it', () => {
    registerViaApi(uniqueAdmin());
    createMealTypeViaApi('Vegetariana');
    createMealTypeViaApi('Sin gluten');
    createCourseViaApi('1º Primaria', ['A']);
    cy.visit('/alumnos/nuevo');
    cy.wait(['@listCourses', '@listMealTypes']);
    firstNameField().type('Ana');
    lastNameField().type('Álvarez');
    courseField().should('be.enabled');
    courseField().select('1º Primaria');

    mealTypeField().should('be.enabled').select('Sin gluten');
    saveButton().click();

    cy.wait('@createStudent').then(({ request, response }) => {
      expect(response?.statusCode).to.equal(201);
      expect((request.body as SentStudentBody).mealTypeId).to.be.a('string');
      expect((response?.body as StudentResponseBody).data.student.mealType).to.include({
        name: 'Sin gluten',
      });
    });
    cy.get('[aria-label="Editar Álvarez, Ana"]').click();
    cy.wait(['@getStudent', '@listMealTypes']);
    cy.get('input#student-cafeteria-no').should('be.checked');
    mealTypeField().find('option:selected').should('have.text', 'Sin gluten');
  });

  it('does not save a student with «Sí» and without a meal type, and says why', () => {
    registerViaApi(uniqueAdmin());
    createMealTypeViaApi('Vegetariana');
    createCourseViaApi('1º Primaria', ['A']);
    cy.visit('/alumnos/nuevo');
    cy.wait(['@listCourses', '@listMealTypes']);
    firstNameField().type('Juan');
    lastNameField().type('García');
    courseField().should('be.enabled');
    courseField().select('1º Primaria');
    cafeteriaYes().click();

    saveButton().click();

    cy.contains(form.errors.mealTypeId.REQUIRED).should('be.visible');
    mealTypeField().should('have.focus').and('have.attr', 'aria-invalid', 'true');
    cy.get('@createStudent.all').should('have.length', 0);
    mealTypeField().select('Vegetariana');
    saveButton().click();
    cy.wait('@createStudent').its('response.statusCode').should('equal', 201);
  });

  it('answers 400 REQUIRED through the API to a student with cafeteria and without meal type', () => {
    registerViaApi(uniqueAdmin());
    createCourseViaApi('1º Primaria', ['A'], (course) => {
      withAccessToken((accessToken) => {
        cy.request({
          method: 'POST',
          url: '/api/students',
          headers: { Authorization: `Bearer ${accessToken}` },
          body: {
            firstName: 'Juan',
            lastName: 'García',
            courseId: course.id,
            cafeteria: true,
            scholarship: false,
          },
          failOnStatusCode: false,
        }).then((response) => {
          expect(response.status).to.equal(400);
          expect((response.body as { error: { details: unknown } }).error.details).to.deep.equal([
            { field: 'mealTypeId', code: 'REQUIRED' },
          ]);
        });
      });
    });
  });

  it('opens a student from before the rule as it was and asks for a meal type only when saving', () => {
    registerViaApi(uniqueAdmin());
    createMealTypeViaApi('Vegetariana');
    createCourseViaApi('1º Primaria', ['A'], (course) => {
      createStudentViaApi({
        firstName: 'Juan',
        lastName: 'García',
        courseId: course.id,
        cafeteria: true,
        scholarship: false,
      });
    });
    cy.visit('/alumnos');
    studentRow('García, Juan').should('contain', 'Sí');

    editLink('García, Juan').click();
    cy.wait(['@getStudent', '@listMealTypes']);
    mealTypeField().should('be.enabled').and('have.value', '');
    saveButton().should('be.disabled');
    firstNameField().type('ito');
    saveButton().click();

    cy.contains(form.errors.mealTypeId.REQUIRED).should('be.visible');
    cy.get('@updateStudent.all').should('have.length', 0);
    mealTypeField().select('Vegetariana');
    saveButton().click();
    cy.wait('@updateStudent').its('response.statusCode').should('equal', 200);
  });

  it('shows the form with a meal type of 100 characters without horizontal scrolling at 360 px and at 1280 px', () => {
    registerViaApi(uniqueAdmin());
    createMealTypeViaApi('x'.repeat(100));
    createCourseViaApi('1º Primaria', ['A']);
    for (const [width, height] of [
      [360, 740],
      [1280, 800],
    ] as const) {
      cy.viewport(width, height);
      cy.visit('/alumnos/nuevo');
      cy.wait(['@listCourses', '@listMealTypes']);

      fillNewStudent('Juan');
      mealTypeField().should('be.enabled').select('x'.repeat(100));
      noHorizontalScroll();
    }
  });
});

describe('students', () => {
  beforeEach(() => {
    cy.intercept('POST', '/api/students').as('createStudent');
    cy.intercept('GET', '/api/students').as('listStudents');
    cy.intercept('GET', '/api/courses').as('listCourses');
    cy.intercept('GET', '/api/meal-types').as('listMealTypes');
  });

  const noHorizontalScroll = () =>
    cy.document().then((document) => {
      expect(document.documentElement.scrollWidth).to.be.at.most(
        document.documentElement.clientWidth,
      );
    });

  it('shows the block with its counter and the filters inside, and keeps the table inside it at 1280 px', () => {
    registerViaApi(uniqueAdmin());
    createCourseViaApi('1º Primaria', ['A'], (course) => {
      createStudentViaApi({
        firstName: 'María del Carmen de la Santísima Trinidad',
        lastName: 'Fernández-Villaverde de la Torre',
        courseId: course.id,
        classId: course.classes[0]?.id,
        cafeteria: true,
        scholarship: true,
      });
    });
    cy.viewport(1280, 800);
    cy.visit('/alumnos');

    cy.get('section[aria-labelledby="students-list-title"]').within(() => {
      cy.contains('h2', es.students.listTitle).should('be.visible');
      cy.get('.cs-list-count').should('have.text', '1 alumno');
      cy.get('#student-search').should('be.visible');
      cy.get('table').should('be.visible');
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

  it('shows the page at 360 px as rows without horizontal scroll', () => {
    registerViaApi(uniqueAdmin());
    createCourseViaApi('1º Primaria', ['A'], (course) => {
      createStudentViaApi({
        firstName: 'Ana',
        lastName: 'Álvarez',
        courseId: course.id,
        cafeteria: false,
      });
    });
    cy.viewport(360, 740);
    cy.visit('/alumnos');

    cy.get('table').should('not.exist');
    cy.get('main li.cs-list-item h3').should('have.length', 1);
    noHorizontalScroll();
  });

  it('lets an administrator create a student with class, cafeteria and scholarship and see them in the list', () => {
    registerViaApi(uniqueAdmin());
    createMealTypeViaApi('Vegetariana');
    createCourseViaApi('1º Primaria', ['A', 'B']);
    cy.visit('/alumnos');
    cy.contains(es.students.empty).should('be.visible');

    cy.contains('a', es.students.create).click();
    cy.wait(['@listCourses', '@listMealTypes']);
    firstNameField().type('Juan');
    lastNameField().type('García');
    courseField().should('be.enabled');
    courseField().select('1º Primaria');
    classField().select('A');
    cy.contains('label', es.students.form.cafeteriaYes).click();
    cy.contains('label', form.scholarship).click();
    cy.get('#student-mealTypeId').should('be.enabled').select('Vegetariana');
    cy.get('#student-observations').type('Necesita apoyo');
    saveButton().click();

    cy.wait('@createStudent').its('response.statusCode').should('equal', 201);
    cy.location('pathname').should('equal', '/alumnos');
    cy.contains('[role="status"]', 'Alumno «Juan García» creado').should('be.visible');
    studentRow('García, Juan').should('contain', '1º Primaria A').and('contain', 'Sí · Con beca');
    cy.contains('Vegetariana').should('not.exist');
    cy.contains('Necesita apoyo').should('not.exist');
  });

  it('starts the sign-up with "No" in the cafeteria, creates a student without touching it and keeps "No" when reopened', () => {
    registerViaApi(uniqueAdmin());
    createCourseViaApi('1º Primaria', ['A']);
    cy.visit('/alumnos/nuevo');
    cy.wait('@listCourses');

    cy.get('input#student-cafeteria-no').should('be.checked');
    cy.get('input#student-cafeteria').should('not.be.checked');
    cy.contains('label', form.scholarship).should('not.exist');
    firstNameField().type('Ana');
    lastNameField().type('Álvarez');
    courseField().should('be.enabled');
    courseField().select('1º Primaria');
    cy.get('#student-mealTypeId').should('be.enabled').and('have.value', '');
    saveButton().click();

    cy.wait('@createStudent').then(({ request, response }) => {
      expect(response?.statusCode).to.equal(201);
      expect((request.body as SentStudentBody).cafeteria).to.equal(false);
    });
    studentRow('Álvarez, Ana').should('contain', '1º Primaria · Sin clase').and('contain', 'No');

    cy.get('[aria-label="Editar Álvarez, Ana"]').click();
    cy.get('input#student-cafeteria-no').should('be.checked');
  });

  it('offers only the classes of the chosen course', () => {
    registerViaApi(uniqueAdmin());
    createCourseViaApi('1º Primaria', ['A', 'B']);
    createCourseViaApi('2º Primaria', ['C']);
    cy.visit('/alumnos/nuevo');
    cy.wait('@listCourses');
    classField().should('be.disabled');

    courseField().should('be.enabled');
    courseField().select('1º Primaria');
    classField().find('option').should('have.length', 3);
    classField().select('B');
    courseField().select('2º Primaria');

    classField().should('have.value', '');
    classField().find('option').should('have.length', 2);
    classField().find('option').last().should('have.text', 'C');
  });

  it('validates before sending: shows the errors, focuses the first field and sends nothing', () => {
    registerViaApi(uniqueAdmin());
    createCourseViaApi('1º Primaria', ['A']);
    cy.visit('/alumnos/nuevo');
    cy.wait('@listCourses');
    courseField().should('be.enabled');

    saveButton().click();

    cy.contains(form.errors.firstName.REQUIRED).should('be.visible');
    cy.contains(form.errors.lastName.REQUIRED).should('be.visible');
    cy.contains(form.errors.courseId.REQUIRED).should('be.visible');
    cy.contains(form.errors.cafeteria.REQUIRED).should('not.exist');
    firstNameField().should('have.focus');
    cy.get('@createStudent.all').should('have.length', 0);
  });

  it('marks the course when someone else deletes it before saving, and keeps what was typed', () => {
    registerViaApi(uniqueAdmin());
    createCourseViaApi('1º Primaria', ['A'], (course) => {
      createCourseViaApi('2º Primaria', ['A']);
      cy.visit('/alumnos/nuevo');
      cy.wait('@listCourses');
      firstNameField().type('Juan');
      lastNameField().type('García');
      courseField().should('be.enabled');
      courseField().select('1º Primaria');
      cy.contains('label', /^No$/).click();
      deleteCourseViaApi(course.id);

      saveButton().click();

      cy.wait('@createStudent').its('response.statusCode').should('equal', 400);
      cy.contains(form.errors.courseId.NOT_FOUND).should('be.visible');
      courseField().should('have.focus');
      firstNameField().should('have.value', 'Juan');
      courseField().find('option').should('have.length', 2);
    });
  });

  it('lets a member create a student', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    createCourseViaApi('1º Primaria', ['A']);
    const memberEmail = admin.email.replace('alumnos.', 'miembro.');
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

    studentsLink().click();
    cy.contains('a', es.students.create).click();
    cy.wait('@listCourses');
    firstNameField().type('Eva');
    lastNameField().type('Gil');
    courseField().should('be.enabled');
    courseField().select('1º Primaria');
    cy.contains('label', /^No$/).click();
    saveButton().click();

    cy.wait('@createStudent').its('response.statusCode').should('equal', 201);
    studentRow('Gil, Eva').should('contain', '1º Primaria');
  });

  it('shows the list as cards and the form on a 360 px screen, without horizontal scrolling', () => {
    registerViaApi(uniqueAdmin());
    createMealTypeViaApi('Vegetariana');
    createCourseViaApi('Educación Infantil de tres años', ['A']);
    cy.viewport(360, 740);
    cy.visit('/alumnos/nuevo');
    cy.wait(['@listCourses', '@listMealTypes']);
    firstNameField().type('Juan');
    lastNameField().type('García de la Fuente y Fernández de Córdoba');
    courseField().should('be.enabled');
    courseField().select('Educación Infantil de tres años');
    cy.contains('label', es.students.form.cafeteriaYes).click();
    cy.get('#student-mealTypeId').should('be.enabled').select('Vegetariana');
    cy.get('#student-observations').type('Una observación bastante larga '.repeat(8));
    noHorizontalScroll();
    saveButton().click();

    cy.wait('@createStudent').its('response.statusCode').should('equal', 201);
    cy.get('table').should('not.exist');
    cy.contains('main li h3', 'García de la Fuente').should('be.visible');
    noHorizontalScroll();
  });

  describe('search, filters and pagination (US15)', () => {
    const filters = es.students.filters;
    const searchBox = () => cy.get('#student-search');
    const courseFilter = () => cy.get('#student-filter-course');
    const classFilter = () => cy.get('#student-filter-class');
    const cafeteriaFilter = () => cy.get('#student-filter-cafeteria');
    const scholarshipFilter = () => cy.get('#student-filter-scholarship');
    const count = () => cy.get('[data-testid="students-count"]');
    const total = () => cy.get('.cs-list-count');
    const shownRows = () => cy.get('tbody th[scope="row"]');
    const search = () => cy.location('search');

    /** 1º Primaria (A y B) y 2º Primaria (A) con cinco alumnos de distintos comedores y clases. */
    function populate() {
      registerViaApi(uniqueAdmin());
      createCourseViaApi('1º Primaria', ['A', 'B'], (first) => {
        createCourseViaApi('2º Primaria', ['A'], (second) => {
          const [classA, classB] = first.classes;
          createStudentViaApi({
            firstName: 'Juan',
            lastName: 'García López',
            courseId: first.id,
            classId: classA?.id ?? '',
            cafeteria: true,
            scholarship: true,
          });
          createStudentViaApi({
            firstName: 'Ana',
            lastName: 'García',
            courseId: first.id,
            cafeteria: true,
            scholarship: false,
          });
          createStudentViaApi({
            firstName: 'José',
            lastName: 'Muñoz',
            courseId: first.id,
            classId: classB?.id ?? '',
            cafeteria: false,
          });
          createStudentViaApi({
            firstName: 'Luis',
            lastName: 'Pérez',
            courseId: second.id,
            classId: second.classes[0]?.id ?? '',
            cafeteria: false,
          });
          createStudentViaApi({
            firstName: 'Eva',
            lastName: 'Gil',
            courseId: second.id,
            cafeteria: true,
            scholarship: true,
          });
        });
      });
    }

    it('shows the total and finds students by words of the name, without accents, without writing the text in the URL', () => {
      populate();
      cy.visit('/alumnos');
      total().should('have.text', '5 alumnos');
      count().should('not.exist');

      searchBox().type('juan garcia');
      shownRows().should('have.length', 1).and('have.text', 'García López, Juan');
      count().should('contain', 'Mostrando 1 de 5 alumnos');
      total().should('have.text', '5 alumnos');
      search().should('equal', '');

      searchBox().clear();
      searchBox().type('JOSE munoz');
      shownRows().should('have.length', 1).and('have.text', 'Muñoz, José');
      search().should('equal', '');
    });

    it('filters by course and class, with "Sin clase", and puts them in the URL', () => {
      populate();
      cy.visit('/alumnos');
      classFilter().should('be.disabled');

      courseFilter().select('1º Primaria');
      shownRows().should('have.length', 3);
      search().should('match', /^\?curso=[^&]+$/);
      classFilter().should('be.enabled').select('A');
      shownRows().should('have.length', 1).and('have.text', 'García López, Juan');
      search().should('match', /curso=.+&clase=.+/);
      classFilter().select(es.students.form.classNone);
      shownRows().should('have.length', 1).and('have.text', 'García, Ana');

      courseFilter().select('2º Primaria');
      classFilter().should('have.value', '');
      shownRows().should('have.length', 2);
    });

    it('filters by cafeteria and by scholarship, which only works with the cafeteria', () => {
      populate();
      cy.visit('/alumnos');
      scholarshipFilter().should('be.disabled');

      cafeteriaFilter().select(filters.cafeteriaYes);
      shownRows().should('have.length', 3);
      scholarshipFilter().should('be.enabled').select(filters.scholarshipYes);
      shownRows().should('have.length', 2);
      scholarshipFilter().select(filters.scholarshipNo);
      shownRows().should('have.length', 1).and('have.text', 'García, Ana');
      search().should('equal', '?comedor=si&beca=no');

      cafeteriaFilter().select(filters.cafeteriaNo);
      scholarshipFilter().should('be.disabled').and('have.value', 'all');
      shownRows().should('have.length', 2);
    });

    it('says when nothing matches and clears the search and the filters, leaving the focus on the search', () => {
      populate();
      cy.visit('/alumnos?curso=zzz');
      courseFilter().select('1º Primaria');
      searchBox().type('zzzzz');

      count().should('contain', filters.noResults);
      cy.get('table').should('not.exist');
      cy.contains('button', filters.clear).click();

      searchBox().should('have.value', '').and('have.focus');
      courseFilter().should('have.value', '');
      shownRows().should('have.length', 5);
      total().should('have.text', '5 alumnos');
      search().should('equal', '');
    });

    it('paginates more than 20 students and keeps the page and the filters when the page is reloaded', () => {
      registerViaApi(uniqueAdmin());
      createCourseViaApi('1º Primaria', ['A'], (course) => {
        for (let index = 1; index <= 23; index += 1) {
          const label = String(index).padStart(2, '0');
          createStudentViaApi({
            firstName: `Nombre${label}`,
            lastName: `Apellido${label}`,
            courseId: course.id,
            cafeteria: index % 2 === 0,
            ...(index % 2 === 0 && { scholarship: false }),
          });
        }
      });
      cy.visit('/alumnos');
      total().should('have.text', '23 alumnos');
      shownRows().should('have.length', 20);
      cy.contains('Página 1 de 2').should('be.visible');

      cy.contains('button', es.pagination.next).click();
      shownRows().should('have.length', 3);
      cy.contains('Página 2 de 2').should('be.visible');
      search().should('equal', '?pagina=2');

      cy.reload();
      shownRows().should('have.length', 3);
      cy.contains('Página 2 de 2').should('be.visible');

      cafeteriaFilter().select(filters.cafeteriaYes);
      search().should('equal', '?comedor=si');
      shownRows().should('have.length', 11);
      cy.reload();
      cafeteriaFilter().should('have.value', 'yes');
      shownRows().should('have.length', 11);
    });

    it('ignores a course that does not exist in the URL and does not scroll horizontally with the filters on a 360 px screen', () => {
      populate();
      cy.viewport(360, 740);
      cy.visit('/alumnos?curso=00000000-0000-7000-8000-000000000000&pagina=99');

      cy.get('main li h3').should('have.length', 5);
      courseFilter().should('have.value', '');
      cafeteriaFilter().select(filters.cafeteriaYes);
      cy.get('main li h3').should('have.length', 3);
      noHorizontalScroll();
    });
  });

  describe('editing a student (US17)', () => {
    const edit = es.students.edit;
    const editLink = (name: string) => cy.get(`[aria-label="Editar ${name}"]`);
    const cafeteriaYes = () => cy.contains('label', form.cafeteriaYes);
    const cafeteriaNo = () => cy.contains('label', /^No$/);
    const shownRows = () => cy.get('tbody th[scope="row"]');
    const notice = (name: string) =>
      cy.contains('[role="status"]', `Alumno «${name}» actualizado`).should('be.visible');

    beforeEach(() => {
      cy.intercept('GET', '/api/students/*').as('getStudent');
      cy.intercept('PUT', '/api/students/*').as('updateStudent');
    });

    /** 1º Primaria (A y B) con Juan (con comedor, beca y datos sensibles) y Ana, y 2º Primaria (A). */
    function populate(use?: (courses: { first: ApiCourse; second: ApiCourse }) => void) {
      const admin = uniqueAdmin();
      registerViaApi(admin);
      createMealTypeViaApi('Vegetariana', (mealType) => {
        createCourseViaApi('1º Primaria', ['A', 'B'], (first) => {
          createCourseViaApi('2º Primaria', ['A'], (second) => {
            createStudentViaApi({
              firstName: 'Juan',
              lastName: 'García López',
              courseId: first.id,
              classId: first.classes[0]?.id ?? '',
              cafeteria: true,
              scholarship: true,
              mealTypeId: mealType.id,
              observations: 'Necesita apoyo',
            });
            createStudentViaApi({
              firstName: 'Ana',
              lastName: 'Álvarez',
              courseId: first.id,
              cafeteria: false,
            });
            use?.({ first, second });
          });
        });
      });
      return admin;
    }

    it('edits the name from a filtered list, with every data loaded, and goes back to the same list with the notice', () => {
      populate();
      cy.visit('/alumnos?comedor=si');
      shownRows().should('have.length', 1).and('have.text', 'García López, Juan');

      editLink('García López, Juan').click();

      cy.wait('@getStudent').its('response.statusCode').should('equal', 200);
      cy.location('pathname').should('match', /^\/alumnos\/[0-9a-f-]{36}\/editar$/);
      cy.location('search').should('equal', '');
      firstNameField().should('have.value', 'Juan');
      lastNameField().should('have.value', 'García López');
      courseField().find('option:selected').should('have.text', '1º Primaria');
      classField().find('option:selected').should('have.text', 'A');
      cy.get('input#student-cafeteria').should('be.checked');
      cy.get('#student-mealTypeId').should('be.enabled');
      cy.get('#student-mealTypeId option:selected').should('have.text', 'Vegetariana');
      cy.get('#student-observations').should('have.value', 'Necesita apoyo');
      saveButton().should('be.disabled');

      firstNameField().clear();
      firstNameField().type('Juanito');
      saveButton().should('be.enabled').click();

      cy.wait('@updateStudent').its('response.statusCode').should('equal', 200);
      cy.location('pathname').should('equal', '/alumnos');
      cy.location('search').should('equal', '?comedor=si');
      notice('Juanito García López');
      shownRows().should('have.length', 1).and('have.text', 'García López, Juanito');
      cy.contains('Vegetariana').should('not.exist');
      cy.contains('Necesita apoyo').should('not.exist');
    });

    it('goes back to the same page of the list that it came from', () => {
      registerViaApi(uniqueAdmin());
      createCourseViaApi('1º Primaria', ['A'], (course) => {
        for (let index = 1; index <= 21; index += 1) {
          const label = String(index).padStart(2, '0');
          createStudentViaApi({
            firstName: `Nombre${label}`,
            lastName: `Apellido${label}`,
            courseId: course.id,
            cafeteria: false,
          });
        }
      });
      cy.visit('/alumnos?pagina=2');
      shownRows().should('have.length', 1).and('have.text', 'Apellido21, Nombre21');

      editLink('Apellido21, Nombre21').click();
      firstNameField().type('X');
      saveButton().click();

      cy.wait('@updateStudent').its('response.statusCode').should('equal', 200);
      cy.location('search').should('equal', '?pagina=2');
      notice('Nombre21X Apellido21');
    });

    it('changes the course, which sends the class back to "No class", and the student is listed in the new one', () => {
      populate();
      cy.visit('/alumnos');
      editLink('García López, Juan').click();
      cy.wait('@listCourses');
      classField().find('option:selected').should('have.text', 'A');

      courseField().select('2º Primaria');
      classField().should('have.value', '');
      saveButton().should('be.enabled').click();

      cy.wait('@updateStudent').its('response.statusCode').should('equal', 200);
      studentRow('García López, Juan').should('contain', '2º Primaria · Sin clase');
    });

    it('turns the cafeteria to "No", which hides the scholarship but keeps it and the meal type saved', () => {
      populate();
      cy.visit('/alumnos');
      editLink('García López, Juan').click();
      cy.get('#student-mealTypeId').should('be.enabled');
      cy.get('#student-mealTypeId option:selected').should('have.text', 'Vegetariana');

      cafeteriaNo().click();
      cy.get('#student-mealTypeId option:selected').should('have.text', 'Vegetariana');
      saveButton().should('be.enabled').click();

      cy.wait('@updateStudent').its('response.statusCode').should('equal', 200);
      studentRow('García López, Juan').should('contain', 'No').and('not.contain', 'Sí');
      editLink('García López, Juan').click();
      cy.get('input#student-cafeteria-no').should('be.checked');
      cy.get('#student-mealTypeId option:selected').should('have.text', 'Vegetariana');
      // US-COMEDOR-2: dar de baja del comedor no borra la beca ni el tipo de comida guardados.
      cafeteriaYes().click();
      cy.get('#student-mealTypeId option:selected').should('have.text', 'Vegetariana');
    });

    it('assigns a course to a student whose course was deleted, asking for it before saving', () => {
      populate(({ first }) => {
        deleteCourseViaApi(first.id);
      });
      cy.visit('/alumnos');
      studentRow('Álvarez, Ana').should('contain', 'Sin curso');

      cy.get('[aria-label="Editar Álvarez, Ana"]').click();
      cy.wait('@listCourses');
      cy.contains(form.courseMissing).should('be.visible');
      courseField().should('have.value', '');
      saveButton().should('be.disabled');

      firstNameField().type('X');
      saveButton().should('be.enabled').click();
      cy.contains(form.errors.courseId.REQUIRED).should('be.visible');
      courseField().should('have.focus');
      cy.get('@updateStudent.all').should('have.length', 0);

      courseField().select('2º Primaria');
      classField().select('A');
      saveButton().click();

      cy.wait('@updateStudent').its('response.statusCode').should('equal', 200);
      studentRow('Álvarez, AnaX').should('contain', '2º Primaria A');
    });

    it('marks the course when someone else deletes it before saving, and keeps what was typed', () => {
      populate(({ second }) => {
        cy.visit('/alumnos');
        editLink('García López, Juan').click();
        cy.wait('@listCourses');
        courseField().should('be.enabled');
        courseField().find('option:selected').should('have.text', '1º Primaria');
        courseField().select('2º Primaria');
        deleteCourseViaApi(second.id);

        saveButton().click();

        cy.wait('@updateStudent').its('response.statusCode').should('equal', 400);
        cy.contains(form.errors.courseId.NOT_FOUND).should('be.visible');
        courseField().should('have.focus');
        firstNameField().should('have.value', 'Juan');
        courseField().find('option').should('have.length', 2);
      });
    });

    it('opens the edition when the name is pressed and goes back to the same filtered list, with the name underlined and no sensitive data in the link', () => {
      populate();
      cy.visit('/alumnos?comedor=si');
      shownRows().should('have.length', 1);

      cy.contains('tbody th[scope="row"] a', 'García López, Juan')
        .should('have.css', 'text-decoration-line', 'underline')
        .should('have.attr', 'href')
        .and('match', /^\/alumnos\/[0-9a-f-]{36}\/editar$/);
      cy.contains('tbody th[scope="row"] a', 'García López, Juan').click();

      cy.location('pathname').should('match', /^\/alumnos\/[0-9a-f-]{36}\/editar$/);
      firstNameField().should('have.value', 'Juan');
      cy.contains('a', form.cancel).click();

      cy.location('pathname').should('equal', '/alumnos');
      cy.location('search').should('equal', '?comedor=si');
      shownRows().should('have.length', 1).and('have.text', 'García López, Juan');
    });

    it('opens the edition from the name in the rows of a 360 px screen', () => {
      populate();
      cy.viewport(360, 740);
      cy.visit('/alumnos');

      cy.contains('main li h3 a', 'García López, Juan').click();

      cy.location('pathname').should('match', /^\/alumnos\/[0-9a-f-]{36}\/editar$/);
      firstNameField().should('have.value', 'Juan');
    });

    it('goes back with the same filters when cancelling, and without them after reloading the edition', () => {
      populate();
      cy.visit('/alumnos?comedor=si');
      editLink('García López, Juan').click();
      firstNameField().type('X');

      cy.contains('a', form.cancel).click();

      cy.location('pathname').should('equal', '/alumnos');
      cy.location('search').should('equal', '?comedor=si');
      cy.get('@updateStudent.all').should('have.length', 0);
      shownRows().should('have.length', 1).and('have.text', 'García López, Juan');

      // Recargar la edición conserva el estado de la navegación: se vuelve con los mismos filtros.
      editLink('García López, Juan').click();
      cy.wait('@getStudent');
      cy.reload();
      firstNameField().should('have.value', 'Juan');
      cy.contains('a', form.cancel).click();
      cy.location('search').should('equal', '?comedor=si');

      // Un enlace directo no trae ese estado: se vuelve al listado sin filtros.
      editLink('García López, Juan').click();
      cy.location('pathname').then((editPath) => {
        // Visitar la misma dirección sería recargar (y conservaría el estado): se entra desde otra.
        cy.visit('/onboarding');
        cy.visit(editPath);
      });
      firstNameField().should('have.value', 'Juan');
      cy.contains('a', form.cancel).click();

      cy.location('pathname').should('equal', '/alumnos');
      cy.location('search').should('equal', '');
    });

    it('says that the student does not exist for an unknown id, with a link back to the list', () => {
      registerViaApi(uniqueAdmin());
      cy.visit('/alumnos/00000000-0000-7000-8000-000000000000/editar');

      cy.contains(edit.notFound).should('be.visible');
      cy.get('form').should('not.exist');
      cy.contains('a', es.students.title).click();
      cy.location('pathname').should('equal', '/alumnos');
    });

    it('says the same for an id that is not a UUID', () => {
      registerViaApi(uniqueAdmin());
      cy.visit('/alumnos/no-es-un-uuid/editar');

      cy.contains(edit.notFound).should('be.visible');
    });

    it('lets a member edit a student', () => {
      const admin = populate();
      const memberEmail = admin.email.replace('alumnos.', 'miembro.');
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

      studentsLink().click();
      cy.get('[aria-label="Editar Álvarez, Ana"]').click();
      cy.wait('@listCourses');
      firstNameField().type('X');
      saveButton().should('be.enabled').click();

      cy.wait('@updateStudent').its('response.statusCode').should('equal', 200);
      notice('AnaX Álvarez');
      studentRow('Álvarez, AnaX').should('contain', '1º Primaria');
    });

    it('edits on a 360 px screen from a card, without horizontal scrolling', () => {
      populate();
      cy.viewport(360, 740);
      cy.visit('/alumnos');
      cy.get('main li').should('have.length', 2);

      editLink('García López, Juan').click();
      cy.wait('@listCourses');
      cy.get('#student-observations').type(' Una observación bastante larga '.repeat(8));
      noHorizontalScroll();
      saveButton().should('be.enabled').click();

      cy.wait('@updateStudent').its('response.statusCode').should('equal', 200);
      notice('Juan García López');
      cy.get('table').should('not.exist');
      noHorizontalScroll();
    });
  });

  describe('deleting a student (US18)', () => {
    const texts = es.students.delete;
    const deleteButton = (name: string) => cy.get(`[aria-label="Borrar ${name}"]`);
    const dialog = () => cy.get('[role="dialog"]');
    const confirm = () => cy.contains('[role="dialog"] button', texts.confirm);
    const shownRows = () => cy.get('tbody th[scope="row"]');
    const deletedNotice = (name: string) =>
      cy.contains('[role="status"]', `Alumno «${name}» eliminado`).should('be.visible');

    beforeEach(() => {
      // `listStudents` ya está registrado arriba: registrarlo otra vez contaría cada petición dos veces.
      cy.intercept('DELETE', '/api/students/*').as('deleteStudent');
    });

    /** Da el identificador de un alumno por sus apellidos, leído de la API. */
    function studentIdOf(lastName: string, use: (id: string) => void) {
      withAccessToken((accessToken) => {
        cy.request({
          method: 'GET',
          url: '/api/students',
          headers: { Authorization: `Bearer ${accessToken}` },
        }).then((response) => {
          const students = (
            response.body as { data: { students: { id: string; lastName: string }[] } }
          ).data.students;
          use(students.find((candidate) => candidate.lastName === lastName)?.id ?? '');
        });
      });
    }

    /** 1º Primaria (A y B) con Juan (con comedor) y Ana (sin comedor), y 2º Primaria con Luis. */
    function populate() {
      const admin = uniqueAdmin();
      registerViaApi(admin);
      createCourseViaApi('1º Primaria', ['A', 'B'], (first) => {
        createCourseViaApi('2º Primaria', ['A'], (second) => {
          createStudentViaApi({
            firstName: 'Juan',
            lastName: 'García López',
            courseId: first.id,
            classId: first.classes[0]?.id ?? '',
            cafeteria: true,
            scholarship: true,
            observations: 'Necesita apoyo',
          });
          createStudentViaApi({
            firstName: 'Ana',
            lastName: 'Álvarez',
            courseId: first.id,
            cafeteria: false,
          });
          createStudentViaApi({
            firstName: 'Luis',
            lastName: 'Pérez',
            courseId: second.id,
            cafeteria: false,
          });
        });
      });
      return admin;
    }

    it('deletes a student from a filtered list, keeping the URL, with the notice, the focus on the title and without asking for the list again', () => {
      populate();
      cy.visit('/alumnos?comedor=si');
      cy.wait('@listStudents');
      shownRows().should('have.length', 1).and('have.text', 'García López, Juan');
      cy.get('@listStudents.all').should('have.length', 1);

      deleteButton('García López, Juan').click();

      dialog().should('be.visible').and('contain', '¿Borrar a Juan García López?');
      dialog().should('contain', texts.warning);
      dialog().should('not.contain', 'Vegetariana').and('not.contain', 'Necesita apoyo');
      cy.contains('[role="dialog"] button', texts.cancel).should('have.focus');
      confirm().click();

      cy.wait('@deleteStudent').its('response.statusCode').should('equal', 200);
      dialog().should('not.exist');
      deletedNotice('Juan García López');
      cy.location('pathname').should('equal', '/alumnos');
      cy.location('search').should('equal', '?comedor=si');
      cy.contains(es.students.filters.noResults).should('be.visible');
      cy.get('h1').should('have.focus');
      cy.get('@listStudents.all').should('have.length', 1);
      cy.reload();
      cy.contains('García López, Juan').should('not.exist');
      cy.contains(es.students.filters.noResults).should('be.visible');
      cy.contains('button', es.students.filters.clear).click();
      cy.contains('Álvarez, Ana').should('be.visible');
      shownRows().should('have.length', 2);
    });

    it('shows the previous page when the only student of the last page is deleted, without changing the URL', () => {
      registerViaApi(uniqueAdmin());
      createCourseViaApi('1º Primaria', ['A'], (course) => {
        for (let index = 1; index <= 21; index += 1) {
          const label = String(index).padStart(2, '0');
          createStudentViaApi({
            firstName: `Nombre${label}`,
            lastName: `Apellido${label}`,
            courseId: course.id,
            cafeteria: false,
          });
        }
      });
      cy.visit('/alumnos?pagina=2');
      shownRows().should('have.length', 1).and('have.text', 'Apellido21, Nombre21');

      deleteButton('Apellido21, Nombre21').click();
      confirm().click();

      cy.wait('@deleteStudent').its('response.statusCode').should('equal', 200);
      deletedNotice('Nombre21 Apellido21');
      cy.location('search').should('equal', '?pagina=2');
      shownRows().should('have.length', 20);
      cy.contains('.cs-list-count', '20 alumnos').should('be.visible');
      cy.get('nav[aria-label="' + es.students.pagination + '"]').should('not.exist');
    });

    it('cancels with Escape, deletes nothing and gives the focus back to the button of that row', () => {
      populate();
      cy.visit('/alumnos');
      shownRows().should('have.length', 3);

      deleteButton('Álvarez, Ana').click();
      dialog().should('be.visible');
      cy.get('body').type('{esc}');

      dialog().should('not.exist');
      cy.get('@deleteStudent.all').should('have.length', 0);
      shownRows().should('have.length', 3);
      deleteButton('Álvarez, Ana').should('have.focus');
    });

    it('says the student no longer exists, and loads the list again, when another person deleted it first', () => {
      populate();
      cy.visit('/alumnos');
      cy.wait('@listStudents');
      shownRows().should('have.length', 3);
      deleteButton('Álvarez, Ana').click();
      dialog().should('be.visible');
      studentIdOf('Álvarez', (id) => {
        withAccessToken((accessToken) => {
          cy.request({
            method: 'DELETE',
            url: `/api/students/${id}`,
            headers: { Authorization: `Bearer ${accessToken}` },
          })
            .its('status')
            .should('equal', 200);
        });
      });

      confirm().click();

      cy.wait('@deleteStudent').its('response.statusCode').should('equal', 404);
      dialog().should('not.exist');
      cy.contains('[role="status"]', texts.gone).should('be.visible');
      cy.wait('@listStudents');
      shownRows().should('have.length', 2);
      cy.contains('Álvarez, Ana').should('not.exist');
      cy.get('h1').should('have.focus');
    });

    it('keeps the filter and the empty result when the last student of the filtered course is deleted', () => {
      populate();
      cy.visit('/alumnos');
      cy.get('#student-filter-course').as('course');
      cy.get('@course')
        .find('option')
        .contains('2º Primaria')
        .invoke('val')
        .then((courseId) => {
          cy.get('@course').select('2º Primaria');
          cy.location('search').should('equal', `?curso=${String(courseId)}`);
          shownRows().should('have.length', 1).and('have.text', 'Pérez, Luis');

          deleteButton('Pérez, Luis').click();
          confirm().click();

          cy.wait('@deleteStudent').its('response.statusCode').should('equal', 200);
          deletedNotice('Luis Pérez');
          cy.location('search').should('equal', `?curso=${String(courseId)}`);
          cy.contains(es.students.filters.noResults).should('be.visible');
          cy.get('@course').should('have.value', String(courseId));
          cy.contains('button', es.students.filters.clear).click();
          shownRows().should('have.length', 2);
        });
    });

    it('lets a member delete a student', () => {
      const admin = populate();
      const memberEmail = admin.email.replace('alumnos.', 'miembro.');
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

      studentsLink().click();
      deleteButton('Álvarez, Ana').click();
      confirm().click();

      cy.wait('@deleteStudent').its('response.statusCode').should('equal', 200);
      deletedNotice('Ana Álvarez');
      cy.contains('Álvarez, Ana').should('not.exist');
    });

    it('opens the dialog from a card on a 360 px screen, without horizontal scrolling', () => {
      populate();
      cy.viewport(360, 740);
      cy.visit('/alumnos');
      cy.get('main li').should('have.length', 3);

      deleteButton('García López, Juan').click();

      dialog().should('be.visible');
      noHorizontalScroll();
      confirm().click();
      cy.wait('@deleteStudent').its('response.statusCode').should('equal', 200);
      deletedNotice('Juan García López');
      cy.get('main li').should('have.length', 2);
      noHorizontalScroll();
    });
  });

  it('sends a visitor without a session to the login', () => {
    cy.visit('/alumnos');

    cy.location('pathname').should('equal', '/login');
  });
});
