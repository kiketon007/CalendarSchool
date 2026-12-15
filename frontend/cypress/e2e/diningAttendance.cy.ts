import es from '../../src/i18n/es.json';

const PASSWORD = 'Secreta123!';
const texts = es.dining;
const panel = texts.attendance.panel;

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
}

/**
 * Un colegio con un curso de una clase (Ana con beca y Luis con comedor, Pablo sin él) y un calendario que
 * incluye el «hoy» del backend, creados por la API con la sesión del navegador.
 */
function seedSchool(use: (world: World) => void) {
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
        const students: [string, string, boolean, boolean?][] = [
          ['Ana', 'Zapata', true, true],
          ['Luis', 'Abad', true, false],
          ['Pablo', 'Mora', false],
        ];
        for (const [firstName, lastName, cafeteria, scholarship] of students) {
          cy.request({
            method: 'POST',
            url: '/api/students',
            headers,
            body: {
              firstName,
              lastName,
              courseId: course.id,
              classId,
              cafeteria,
              ...(scholarship === undefined ? {} : { scholarship }),
            },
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
          use({ today, calendarId, classId, past: previousWeekday(today) });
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
    seedSchool(({ classId }) => {
      signInAsMember(admin);

      cy.visit('/comedor');
      cy.get('[data-testid="dining-today-status"]').should('contain', 'hay comedor');
      cy.get('#dining-attendance-class').select(classId);
      cy.contains('button', texts.attendance.section.submit).click();

      cy.location('pathname').should('equal', `/comedor/asistencia/${classId}`);
      cy.contains(texts.attendance.panel.notSaved).should('be.visible');
      count().should('contain', '0 de 2');
      cy.contains('li', 'Ana Zapata').should('contain', panel.scholarship);
      cy.contains('li', 'Luis Abad').should('not.contain', panel.scholarship);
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
    seedSchool(({ classId }) => {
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
    seedSchool(({ classId }) => {
      cy.visit(`/comedor/asistencia/${classId}`);

      cy.get('#dining-attendance-add')
        .find('option')
        .contains('Pablo Mora')
        .then(($option) => {
          cy.get('#dining-attendance-add').select($option.val() as string);
        });
      cy.contains('button', panel.addSubmit).click();
      cy.contains('li', 'Pablo Mora').should('contain', panel.added);
      checkbox('Pablo Mora').should('be.checked');
      count().should('contain', '1 de 3');
      saveButton().click();
      cy.contains(panel.savedNotice).should('be.visible');

      cy.reload();
      cy.contains('li', 'Pablo Mora').should('contain', panel.added);
      cy.contains('button', 'Quitar').click();
      saveButton().click();
      cy.contains(panel.savedNotice).should('be.visible');
      cy.contains('li', 'Pablo Mora').should('not.exist');
    });
  });

  it('warns before leaving with unsaved marks and lets the person stay or leave', () => {
    registerViaApi(uniqueAdmin());
    seedSchool(({ classId }) => {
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
    registerViaApi(uniqueAdmin());
    seedSchool(({ classId, calendarId, past }) => {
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

  it('draws the panel at 360 px without horizontal scrolling and with comfortable checkboxes', () => {
    cy.viewport(360, 740);
    registerViaApi(uniqueAdmin());
    seedSchool(({ classId }) => {
      cy.visit(`/comedor/asistencia/${classId}`);

      count().should('be.visible');
      cy.get('.cs-attendance-row').each(($row) => {
        expect($row[0]?.getBoundingClientRect().height).to.be.at.least(44);
      });
      expectNoHorizontalScroll();
    });
  });
});
