import es from '../../src/i18n/es.json';

const PASSWORD = 'Secreta123!';
const texts = es.users;
const classTexts = es.users.defaultClass;

/** Cada ejecución del E2E parte de una base vacía; los datos únicos evitan choques entre tests. */
const runId = Date.now();
let sequence = 0;
function uniqueAdmin() {
  sequence += 1;
  const id = `${runId}c${sequence}`;
  return {
    schoolName: `Colegio Clase ${id}`,
    email: `clase.${id}@example.com`,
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

/** Crea el curso «1º Primaria» con las clases A y B por la API, con la sesión del navegador. */
function createCourse() {
  return cy
    .request({
      method: 'POST',
      url: '/api/auth/refresh',
      headers: { Origin: 'http://localhost:4173' },
    })
    .then((refreshed) => {
      const accessToken = (refreshed.body as { data: { session: { accessToken: string } } }).data
        .session.accessToken;
      return cy.request({
        method: 'POST',
        url: '/api/courses',
        headers: { Authorization: `Bearer ${accessToken}` },
        body: { name: '1º Primaria', classes: [{ name: 'A' }, { name: 'B' }] },
      });
    });
}

/** Crea un miembro activo del colegio del administrador. */
function createMember(admin: TestAdmin) {
  const email = admin.email.replace('clase.', 'miembro.');
  return cy
    .task('createUser', { schoolEmail: admin.email, email, password: PASSWORD, role: 'MEMBER' })
    .then(() => email);
}

const rowOf = (email: string) =>
  cy.contains('[data-testid="users-page"] table[aria-labelledby="users-title"] tbody tr', email);

describe('default class of a user', () => {
  beforeEach(() => {
    cy.intercept('GET', '/api/users').as('listUsers');
    cy.intercept('PUT', '/api/users/*/default-class').as('setDefaultClass');
  });

  it('is assigned from the users page, shows in the row and preselects the class in /comedor for the member', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    createCourse();
    createMember(admin).then((memberEmail) => {
      cy.visit('/usuarios');
      cy.wait('@listUsers');
      rowOf(memberEmail).should('contain', classTexts.none);

      // Cancelar no envía nada.
      rowOf(memberEmail).contains('button', classTexts.action).click();
      cy.get('[role="dialog"]').should('contain', 'Miembro Prueba');
      cy.get('[role="dialog"]').find('select').should('have.value', '');
      cy.get('[role="dialog"]').contains('button', classTexts.cancel).click();
      cy.get('[role="dialog"]').should('not.exist');
      rowOf(memberEmail).should('contain', classTexts.none);

      // Elegir «A» y guardar.
      rowOf(memberEmail).contains('button', classTexts.action).click();
      cy.get('[role="dialog"]').find('select').select('A');
      cy.get('[role="dialog"]').contains('button', classTexts.save).click();
      cy.wait('@setDefaultClass').its('response.statusCode').should('equal', 200);
      cy.get('[role="dialog"]').should('not.exist');
      rowOf(memberEmail).should('contain', '1º Primaria · A');

      // El miembro entra y ve la clase elegida, sin pasar lista por sí sola.
      cy.clearCookies();
      cy.visit('/login');
      cy.get('#login-email').type(memberEmail);
      cy.get('#login-password').type(PASSWORD);
      cy.get('button[type="submit"]').click();
      cy.location('pathname').should('equal', '/onboarding');
      cy.visit('/comedor');
      cy.get('#dining-attendance-class').find('option:selected').should('have.text', 'A');
      cy.location('pathname').should('equal', '/comedor');

      // Elegir otra a mano no se guarda: al volver a /comedor sale otra vez la asignada.
      cy.get('#dining-attendance-class').select('B');
      cy.get('#dining-attendance-class').find('option:selected').should('have.text', 'B');
      cy.visit('/comedor');
      cy.get('#dining-attendance-class').find('option:selected').should('have.text', 'A');
    });
  });

  it('applies to the administrator too, and leaves «Elige una clase» when the class is deleted', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    createCourse().then((created) => {
      const courseId = (created.body as { data: { course: { id: string } } }).data.course.id;
      cy.visit('/usuarios');
      cy.wait('@listUsers');

      rowOf(admin.email).contains('button', classTexts.action).click();
      cy.get('[role="dialog"]').find('select').select('B');
      cy.get('[role="dialog"]').contains('button', classTexts.save).click();
      cy.wait('@setDefaultClass').its('response.statusCode').should('equal', 200);
      rowOf(admin.email).should('contain', '1º Primaria · B');

      // La sesión se renovó: /comedor ya la muestra elegida.
      cy.visit('/comedor');
      cy.get('#dining-attendance-class').find('option:selected').should('have.text', 'B');

      // Se borra el curso y, al renovar la sesión, la clase por defecto desaparece sin error.
      cy.request({
        method: 'POST',
        url: '/api/auth/refresh',
        headers: { Origin: 'http://localhost:4173' },
      }).then((refreshed) => {
        const accessToken = (refreshed.body as { data: { session: { accessToken: string } } }).data
          .session.accessToken;
        cy.request({
          method: 'DELETE',
          url: `/api/courses/${courseId}`,
          headers: { Authorization: `Bearer ${accessToken}` },
        });
      });
      cy.visit('/usuarios');
      cy.wait('@listUsers');
      rowOf(admin.email).should('contain', classTexts.none);
      cy.visit('/comedor');
      cy.get('[data-testid="dining-today-status"]').should('exist');
    });
  });

  it('does not offer the button on a suspended user', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    createMember(admin).then((memberEmail) => {
      cy.task('setUserStatus', { email: memberEmail, status: 'SUSPENDED' }).should('equal', 1);
      cy.visit('/usuarios');
      cy.wait('@listUsers');

      rowOf(memberEmail).should('contain', texts.status.SUSPENDED);
      rowOf(memberEmail).contains('button', classTexts.action).should('not.exist');
      rowOf(admin.email).contains('button', classTexts.action).should('exist');
    });
  });
});
