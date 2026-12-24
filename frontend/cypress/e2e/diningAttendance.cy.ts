import es from '../../src/i18n/es.json';
import { SUBJECT_COLOR_STYLES } from '../../src/utils/subjectColors';

const PASSWORD = 'Secreta123!';
const texts = es.dining;
const panel = texts.attendance.panel;

/** `#rrggbb` como lo devuelve el navegador al leer un estilo calculado. */
function rgbOf(hex: string): string {
  const value = Number.parseInt(hex.slice(1), 16);
  return `rgb(${value >> 16}, ${(value >> 8) & 255}, ${value & 255})`;
}

/** Cada ejecución del E2E parte de una base vacía; los datos únicos evitan choques entre tests. */
const runId = Date.now();
let sequence = 0;
function uniqueAdmin() {
  sequence += 1;
  const id = `${runId}a${sequence}`;
  return {
    schoolName: `Colegio Lista ${id}`,
    email: `lista.${id}@example.com`,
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

function addDays(date: string, days: number): string {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

/** El último día laborable anterior a la fecha dada. */
function previousWeekday(date: string): string {
  let day = addDays(date, -1);
  while ([0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay())) {
    day = addDays(day, -1);
  }
  return day;
}

const fullDate = new Intl.DateTimeFormat('es', { dateStyle: 'full', timeZone: 'UTC' });
const dayButton = (date: string) =>
  cy.get(`button[aria-label="${fullDate.format(new Date(`${date}T00:00:00Z`))}"]`);

interface World {
  /** «Hoy» según el backend de E2E: el último día laborable, nunca el del navegador. */
  today: string;
  calendarId: string;
  classId: string;
  /** El día laborable anterior a hoy, para corregir como administrador. */
  past: string;
  /** Datos para cambiar alumnos y tipos de comida por la API desde un test. */
  courseId: string;
  students: Record<'ana' | 'luis' | 'pablo', string>;
  headers: { Authorization: string };
}

/**
 * Un colegio con un curso de una clase, dos tipos de comida (el primero, «Sin gluten», es azul; el segundo,
 * «Vegetariana», índigo) y un calendario que incluye el «hoy» del backend, creados por la API con la sesión
 * del navegador: Ana con comedor, beca y «Sin gluten», Luis con comedor y sin tipo (un alumno anterior a
 * US-CONFIG-MEALS_f, que la aplicación ya no deja crear: lo da la tarea `createLegacyStudent`), y Pablo sin comedor
 * y con «Vegetariana» (que conserva al dejar el comedor).
 */
function seedSchool(admin: TestAdmin, use: (world: World) => void) {
  withAccessToken((accessToken) => {
    const headers = { Authorization: `Bearer ${accessToken}` };
    cy.request({ url: '/api/dining/today', headers }).then((todayResponse) => {
      const today = (todayResponse.body as { data: { today: { date: string } } }).data.today.date;
      cy.request({
        method: 'POST',
        url: '/api/courses',
        headers,
        body: { name: '1º Primaria', classes: [{ name: 'A' }] },
      }).then((courseResponse) => {
        const course = (
          courseResponse.body as {
            data: { course: { id: string; classes: { id: string }[] } };
          }
        ).data.course;
        const classId = course.classes[0]?.id ?? '';
        const mealTypeIds: Record<string, string> = {};
        for (const name of ['Sin gluten', 'Vegetariana']) {
          cy.request({ method: 'POST', url: '/api/meal-types', headers, body: { name } }).then(
            (response) => {
              mealTypeIds[name] = (
                response.body as { data: { mealType: { id: string } } }
              ).data.mealType.id;
            },
          );
        }
        const studentIds = {} as World['students'];
        const students: ['ana' | 'luis' | 'pablo', string, string, boolean, boolean, string?][] = [
          ['ana', 'Ana', 'Zapata', true, true, 'Sin gluten'],
          ['luis', 'Luis', 'Abad', true, false],
          ['pablo', 'Pablo', 'Mora', true, false, 'Vegetariana'],
        ];
        for (const [key, firstName, lastName, cafeteria, scholarship, mealType] of students) {
          cy.then(() => {
            const person = { firstName, lastName, courseId: course.id, classId };
            if (key === 'luis') {
              cy.task('createLegacyStudent', {
                schoolEmail: admin.email,
                courseId: course.id,
                classId,
                firstName,
                lastName,
              }).then((id) => {
                studentIds.luis = id as string;
              });
              return;
            }
            cy.request({
              method: 'POST',
              url: '/api/students',
              headers,
              body: {
                ...person,
                cafeteria,
                scholarship,
                ...(mealType === undefined ? {} : { mealTypeId: mealTypeIds[mealType] }),
              },
            }).then((created) => {
              const id = (created.body as { data: { student: { id: string } } }).data.student.id;
              studentIds[key] = id;
              if (key === 'pablo') {
                // Sin comedor conserva el tipo de comida (US-CONFIG-MEALS_c): así se puede añadir a la lista.
                cy.request({
                  method: 'PUT',
                  url: `/api/students/${id}`,
                  headers,
                  body: { ...person, cafeteria: false },
                });
              }
            });
          });
        }
        cy.request({
          method: 'POST',
          url: '/api/dining/calendars',
          headers,
          body: {
            name: `Curso ${runId}-${sequence}`,
            startDate: addDays(today, -40),
            endDate: addDays(today, 200),
            priceCents: 650,
          },
        }).then((calendarResponse) => {
          const calendarId = (calendarResponse.body as { data: { calendar: { id: string } } }).data
            .calendar.id;
          use({
            today,
            calendarId,
            classId,
            past: previousWeekday(today),
            courseId: course.id,
            students: studentIds,
            headers,
          });
        });
      });
    });
  });
}

/** Cierra la sesión del administrador y entra como un `MEMBER` del mismo colegio. */
function signInAsMember(admin: TestAdmin) {
  const memberEmail = admin.email.replace('lista.', 'miembro.');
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
}

const checkbox = (name: string) =>
  cy.contains('label', name).parent().find('input[type="checkbox"]');
const count = () => cy.get('[data-testid="dining-attendance-count"]');
const saveButton = () => cy.contains('button', panel.save);

function expectNoHorizontalScroll() {
  cy.document().then((document) => {
    expect(document.documentElement.scrollWidth).to.be.at.most(
      document.documentElement.clientWidth,
    );
  });
}

describe('dining attendance', () => {
  it('lets a member take attendance of today: mark everyone, unmark one, save and see it saved after reloading', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    seedSchool(admin, ({ classId }) => {
      signInAsMember(admin);

      cy.visit('/comedor');
      cy.get('[data-testid="dining-today-status"]').should('contain', 'hay comedor');
      cy.get('#dining-attendance-class').select(classId);
      cy.contains('button', texts.attendance.section.submit).click();

      cy.location('pathname').should('equal', `/comedor/asistencia/${classId}`);
      cy.contains(texts.attendance.panel.notSaved).should('be.visible');
      count().should('contain', '0 de 2');
      // El tipo de comida, con su color y su nombre escrito; sin tipo no hay chip; y ya no hay beca.
      cy.contains('li', 'Ana Zapata').within(() => {
        cy.contains('Sin gluten').should(
          'have.css',
          'background-color',
          rgbOf(SUBJECT_COLOR_STYLES.blue.background),
        );
        cy.get('input[type="checkbox"]').should('have.attr', 'aria-describedby');
      });
      cy.contains('li', 'Luis Abad').should('have.text', 'Luis Abad');
      cy.get('.cs-attendance-row').should('not.contain', 'Beca');
      cy.get('.cs-attendance-row--scholarship').should('not.exist');
      cy.contains('button', panel.markAll).click();
      checkbox('Luis Abad').uncheck();
      count().should('contain', '1 de 2');
      saveButton().click();
      cy.contains(panel.savedNotice).should('be.visible');
      cy.get('[data-testid="dining-attendance-saved"]').should('contain', 'Lista guardada a las');

      cy.reload();
      count().should('contain', '1 de 2');
      checkbox('Ana Zapata').should('be.checked');
      checkbox('Luis Abad').should('not.be.checked');
    });
  });

  it('saves an empty list, which is not the same as not having taken attendance', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    seedSchool(admin, ({ classId }) => {
      cy.visit(`/comedor/asistencia/${classId}`);
      cy.contains(panel.notSaved).should('be.visible');

      saveButton().click();
      cy.contains(panel.savedNotice).should('be.visible');

      cy.reload();
      cy.get('[data-testid="dining-attendance-saved"]').should('contain', 'Lista guardada a las');
      count().should('contain', '0 de 2');
    });
  });

  it('adds a student without dining, counts them and removes them again', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    seedSchool(admin, ({ classId }) => {
      cy.visit(`/comedor/asistencia/${classId}`);

      cy.get('#dining-attendance-add')
        .find('option')
        .contains('Pablo Mora')
        .then(($option) => {
          cy.get('#dining-attendance-add').select($option.val() as string);
        });
      cy.contains('button', panel.addSubmit).click();
      cy.contains('li', 'Pablo Mora').should('contain', panel.added);
      // Un alumno sin comedor también muestra su tipo, antes y después de guardar.
      cy.contains('li', 'Pablo Mora')
        .contains('Vegetariana')
        .should('have.css', 'background-color', rgbOf(SUBJECT_COLOR_STYLES.indigo.background));
      checkbox('Pablo Mora').should('be.checked');
      count().should('contain', '1 de 3');
      saveButton().click();
      cy.contains(panel.savedNotice).should('be.visible');

      cy.reload();
      cy.contains('li', 'Pablo Mora').should('contain', panel.added);
      cy.contains('li', 'Pablo Mora').should('contain', 'Vegetariana');
      cy.contains('button', 'Quitar').click();
      saveButton().click();
      cy.contains(panel.savedNotice).should('be.visible');
      cy.contains('li', 'Pablo Mora').should('not.exist');
    });
  });

  it('shows an administrator the same meal types, and still no scholarship', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    seedSchool(admin, ({ classId }) => {
      cy.visit(`/comedor/asistencia/${classId}`);

      cy.contains('li', 'Ana Zapata').should('contain', 'Sin gluten');
      cy.contains('li', 'Luis Abad').should('have.text', 'Luis Abad');
      cy.get('.cs-attendance-row').should('not.contain', 'Beca');
    });
  });

  it('follows the color of the meal type when the administrator changes it', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    seedSchool(admin, ({ classId, headers }) => {
      cy.request({ url: '/api/meal-types', headers }).then((response) => {
        const types = (response.body as { data: { mealTypes: { id: string; name: string }[] } })
          .data.mealTypes;
        const glutenFree = types.find(({ name }) => name === 'Sin gluten')?.id ?? '';
        cy.request({
          method: 'PATCH',
          url: `/api/meal-types/${glutenFree}`,
          headers,
          body: { color: 'orange' },
        });
      });

      cy.visit(`/comedor/asistencia/${classId}`);

      cy.contains('li', 'Ana Zapata')
        .contains('Sin gluten')
        .should('have.css', 'background-color', rgbOf(SUBJECT_COLOR_STYLES.orange.background));
    });
  });

  it('warns before leaving with unsaved marks and lets the person stay or leave', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    seedSchool(admin, ({ classId }) => {
      cy.visit(`/comedor/asistencia/${classId}`);
      checkbox('Ana Zapata').check();

      cy.contains('[aria-label="' + es.header.navigation + '"] a', es.header.courses).click();
      cy.get('[role="dialog"]').within(() => {
        cy.contains('button', es.dining.attendance.unsaved.stay).should('have.focus');
        cy.contains('button', es.dining.attendance.unsaved.stay).click();
      });
      cy.location('pathname').should('equal', `/comedor/asistencia/${classId}`);
      checkbox('Ana Zapata').should('be.checked');

      cy.contains('[aria-label="' + es.header.navigation + '"] a', es.header.courses).click();
      cy.contains('[role="dialog"] button', es.dining.attendance.unsaved.leave).click();
      cy.location('pathname').should('equal', '/cursos');
    });
  });

  it('lets an administrator correct the list of a past day, and the calendar then protects it, its period and its archive', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    seedSchool(admin, ({ classId, calendarId, past }) => {
      cy.visit(`/comedor/asistencia/${classId}?fecha=${past}`);
      cy.get('#dining-attendance-day').should('have.value', past);
      checkbox('Ana Zapata').check();
      saveButton().click();
      cy.contains(panel.savedNotice).should('be.visible');

      // No se puede marcar sin comedor un día que ya tiene lista.
      cy.visit(`/comedor/calendarios/${calendarId}`);
      dayButton(past).click();
      cy.contains('button', texts.calendar.days.save).click();
      cy.get('[role="alert"]').should('contain', 'ya tienen lista');
      dayButton(past).should('have.attr', 'aria-pressed', 'true');

      // No se puede mover el fin del periodo antes de la lista.
      cy.get('#dining-data-end').clear();
      cy.get('#dining-data-end').type(addDays(past, -1));
      cy.contains('button', texts.calendar.data.submit).click();
      cy.contains(texts.fieldErrors.endDate.NOT_ALLOWED).should('be.visible');

      // Archivar con días sin lista exige confirmarlos.
      cy.contains('button', texts.calendar.archive.button).click();
      cy.get('[role="dialog"]').within(() => {
        cy.contains(texts.archiveModal.daysTitle).should('be.visible');
        cy.contains('button', texts.archiveModal.confirmWithDays).click();
      });
      cy.location('pathname').should('equal', '/comedor');
    });
  });

  it('draws the panel at 360 px without horizontal scrolling, with comfortable checkboxes and a 100-character meal type', () => {
    cy.viewport(360, 740);
    const admin = uniqueAdmin();
    registerViaApi(admin);
    seedSchool(admin, ({ classId, courseId, students, headers }) => {
      const longName = 'x'.repeat(100);
      cy.request({
        method: 'POST',
        url: '/api/meal-types',
        headers,
        body: { name: longName },
      }).then((response) => {
        const mealTypeId = (response.body as { data: { mealType: { id: string } } }).data.mealType
          .id;
        cy.request({
          method: 'PUT',
          url: `/api/students/${students.luis}`,
          headers,
          body: {
            firstName: 'Luis',
            lastName: 'Abad',
            courseId,
            classId,
            cafeteria: true,
            scholarship: false,
            mealTypeId,
          },
        });
      });
      cy.visit(`/comedor/asistencia/${classId}`);
      cy.contains('li', 'Luis Abad').should('contain', longName);

      count().should('be.visible');
      cy.get('.cs-attendance-row').each(($row) => {
        expect($row[0]?.getBoundingClientRect().height).to.be.at.least(44);
      });
      expectNoHorizontalScroll();
    });
  });

  describe('the meal type of an added student (US-COMEDOR-19)', () => {
    /** Marca como predeterminado el tipo de comida con ese nombre, por la API. */
    function makeDefault(headers: World['headers'], name: string) {
      cy.request({ url: '/api/meal-types', headers }).then((response) => {
        const types = (response.body as { data: { mealTypes: { id: string; name: string }[] } })
          .data.mealTypes;
        const id = types.find((type) => type.name === name)?.id ?? '';
        cy.request({
          method: 'PATCH',
          url: `/api/meal-types/${id}`,
          headers,
          body: { isDefault: true },
        });
      });
    }

    const addSelect = () => cy.get('#dining-attendance-add');
    const question = (name: string) =>
      cy.contains('[role="status"]', `${name} tiene el tipo predeterminado`);

    /** El tipo de comida y la comida de un alumno por la API, con su ficha. */
    function studentOf(headers: World['headers'], id: string) {
      return cy.request({ url: `/api/students/${id}`, headers }).then(
        (response) =>
          (
            response.body as {
              data: { student: { cafeteria: boolean; mealType: { name: string } | null } };
            }
          ).data.student,
      );
    }

    it('asks whether to change the default type, changes it and saves it in the record of the student', () => {
      const admin = uniqueAdmin();
      registerViaApi(admin);
      seedSchool(admin, ({ classId, headers, students }) => {
        makeDefault(headers, 'Vegetariana');
        cy.visit(`/comedor/asistencia/${classId}`);
        addSelect().select('Pablo Mora');
        cy.contains('button', panel.addSubmit).click();

        question('Pablo Mora').should('be.visible');
        cy.contains('li', 'Pablo Mora').should('contain', 'Vegetariana');
        cy.get('button[aria-label="Cambiar el tipo de comida de Pablo Mora"]').click();
        cy.get('select[id$="meal-type-select"]').select('Sin gluten');
        cy.contains('li', 'Pablo Mora')
          .find('.cs-meal-type-chip')
          .should('have.text', 'Sin gluten');
        saveButton().click();

        cy.contains(panel.savedNotice).should('be.visible');
        cy.contains('[role="status"]', 'tiene el tipo predeterminado').should('not.exist');
        studentOf(headers, students.pablo).then((student) => {
          expect(student.cafeteria).to.equal(false);
          expect(student.mealType?.name).to.equal('Sin gluten');
        });
        cy.reload();
        cy.contains('li', 'Pablo Mora').should('contain', 'Sin gluten');
        cy.contains('[role="status"]', 'tiene el tipo predeterminado').should('not.exist');
      });
    });

    it('keeps the default type when «Mantener» is pressed and sends nothing about it', () => {
      const admin = uniqueAdmin();
      registerViaApi(admin);
      seedSchool(admin, ({ classId, headers, students }) => {
        makeDefault(headers, 'Vegetariana');
        cy.intercept('PUT', '/api/dining/attendance/classes/**').as('saveList');
        cy.visit(`/comedor/asistencia/${classId}`);
        addSelect().select('Pablo Mora');
        cy.contains('button', panel.addSubmit).click();

        cy.get('button[aria-label="Mantener el tipo de comida de Pablo Mora"]').click();
        cy.contains('[role="status"]', 'tiene el tipo predeterminado').should('not.exist');
        saveButton().click();

        cy.wait('@saveList').then(({ request }) => {
          expect(JSON.stringify(request.body)).not.to.contain('mealTypeId');
        });
        studentOf(headers, students.pablo).then((student) => {
          expect(student.mealType?.name).to.equal('Vegetariana');
        });
      });
    });

    it('offers the select, with the default chosen, to a student without a type and saves it in their record', () => {
      const admin = uniqueAdmin();
      registerViaApi(admin);
      seedSchool(admin, ({ classId, courseId, headers }) => {
        makeDefault(headers, 'Vegetariana');
        cy.request({
          method: 'POST',
          url: '/api/students',
          headers,
          body: { firstName: 'Elena', lastName: 'Sanz', courseId, classId, cafeteria: false },
        }).then((created) => {
          const elena = (created.body as { data: { student: { id: string } } }).data.student.id;
          cy.visit(`/comedor/asistencia/${classId}`);
          addSelect().select('Elena Sanz');
          cy.contains('button', panel.addSubmit).click();

          cy.get('select[id$="meal-type-select"]')
            .find('option:selected')
            .should('have.text', 'Vegetariana');
          cy.contains('li', 'Elena Sanz')
            .find('.cs-meal-type-chip')
            .should('have.text', 'Vegetariana');
          saveButton().click();

          cy.contains(panel.savedNotice).should('be.visible');
          studentOf(headers, elena).then((student) => {
            expect(student.cafeteria).to.equal(false);
            expect(student.mealType?.name).to.equal('Vegetariana');
          });
        });
      });
    });

    it('lets a member answer the question too, and keeps the 44 px buttons without horizontal scrolling at 360 px', () => {
      cy.viewport(360, 740);
      const admin = uniqueAdmin();
      registerViaApi(admin);
      seedSchool(admin, ({ classId, headers }) => {
        makeDefault(headers, 'Vegetariana');
        signInAsMember(admin);
        cy.visit(`/comedor/asistencia/${classId}`);
        addSelect().select('Pablo Mora');
        cy.contains('button', panel.addSubmit).click();

        question('Pablo Mora').should('be.visible');
        cy.get('button[aria-label="Cambiar el tipo de comida de Pablo Mora"]')
          .invoke('outerHeight')
          .should('be.at.least', 44);
        cy.get('button[aria-label="Mantener el tipo de comida de Pablo Mora"]')
          .invoke('outerHeight')
          .should('be.at.least', 44);
        expectNoHorizontalScroll();
        cy.get('button[aria-label="Cambiar el tipo de comida de Pablo Mora"]').click();
        cy.get('select[id$="meal-type-select"]').invoke('outerHeight').should('be.at.least', 44);
        expectNoHorizontalScroll();
      });
    });
  });
});
