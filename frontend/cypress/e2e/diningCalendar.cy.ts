import es from '../../src/i18n/es.json';
import { madridToday, proposedPeriod } from '../../src/utils/madridDate';

const PASSWORD = 'Secreta123!';
const texts = es.dining;

/** Cada ejecución del E2E parte de una base vacía; los datos únicos evitan choques entre tests. */
const runId = Date.now();
let sequence = 0;
function uniqueAdmin() {
  sequence += 1;
  const id = `${runId}d${sequence}`;
  return {
    schoolName: `Colegio Comedor ${id}`,
    email: `comedor.${id}@example.com`,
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

/** El periodo y el nombre que propone el formulario hoy, calculados con la misma regla que la interfaz. */
const proposal = proposedPeriod(madridToday());
const startYear = Number(proposal.startDate.slice(0, 4));

const fullDate = new Intl.DateTimeFormat('es', { dateStyle: 'full', timeZone: 'UTC' });
/** El nombre accesible de un día de la cuadrícula, como «lunes, 12 de octubre de 2026». */
const dayName = (date: string) => fullDate.format(new Date(`${date}T00:00:00Z`));
const dayButton = (date: string) => cy.get(`button[aria-label="${dayName(date)}"]`);

/** El primer día laborable desde la fecha dada (los fines de semana no son botones). */
function weekdayOnOrAfter(date: string): string {
  const next = new Date(`${date}T00:00:00Z`);
  while (next.getUTCDay() === 0 || next.getUTCDay() === 6) {
    next.setUTCDate(next.getUTCDate() + 1);
  }
  return next.toISOString().slice(0, 10);
}

const SEPTEMBER_DAY = weekdayOnOrAfter(`${String(startYear)}-10-13`);
const CHRISTMAS_FROM = weekdayOnOrAfter(`${String(startYear)}-12-21`);
const CHRISTMAS_TO = `${String(startYear + 1)}-01-06`;
const CHRISTMAS_DAY = weekdayOnOrAfter(`${String(startYear)}-12-24`);

function expectNoHorizontalScroll() {
  cy.document().then((document) => {
    expect(document.documentElement.scrollWidth).to.be.at.most(
      document.documentElement.clientWidth,
    );
  });
}

/** Crea el calendario desde el formulario con la propuesta y el precio indicado. */
function createWithProposal(price: string) {
  cy.visit('/comedor/calendarios/nuevo');
  cy.get('#dining-name').should('have.value', proposal.name);
  cy.get('#dining-start-date').should('have.value', proposal.startDate);
  cy.get('#dining-end-date').should('have.value', proposal.endDate);
  cy.get('#dining-price').type(price);
  cy.contains('button', texts.form.submit).click();
  cy.location('pathname').should('match', /^\/comedor\/calendarios\/[0-9a-f-]{36}$/);
}

describe('dining calendar', () => {
  it('creates the calendar with the proposed period, marks a range and single days, changes the price and brings the start forward', () => {
    registerViaApi(uniqueAdmin());

    createWithProposal('6,5');
    cy.contains(`Calendario «${proposal.name}» creado`).should('be.visible');
    cy.contains(texts.status.active).should('be.visible');

    // Un rango (Navidad) y un día suelto; nada se guarda hasta «Guardar los días».
    cy.get('#dining-range-from').type(CHRISTMAS_FROM);
    cy.get('#dining-range-to').type(CHRISTMAS_TO);
    cy.contains('button', texts.calendar.range.mark).click();
    dayButton(SEPTEMBER_DAY).click();
    dayButton(CHRISTMAS_DAY).should('have.attr', 'aria-pressed', 'true');
    cy.contains('button', texts.calendar.days.save).should('be.enabled').click();
    cy.contains(texts.calendar.days.saved).should('be.visible');

    // Persistido: tras recargar siguen marcados; se desmarca uno y se guarda.
    cy.reload();
    dayButton(CHRISTMAS_DAY).should('have.attr', 'aria-pressed', 'true');
    dayButton(SEPTEMBER_DAY).should('have.attr', 'aria-pressed', 'true');
    dayButton(SEPTEMBER_DAY).click();
    dayButton(SEPTEMBER_DAY).should('have.attr', 'aria-pressed', 'false');
    cy.contains('button', texts.calendar.days.save).click();
    cy.contains(texts.calendar.days.saved).should('be.visible');

    // Precio nuevo: aparece un tramo más y el aviso dice desde cuándo.
    cy.contains(/Se aplicará desde el/u).should('be.visible');
    cy.get('#dining-new-price').type('7,2');
    cy.contains('button', texts.calendar.price.submit).click();
    cy.contains(/Precio cambiado: se aplica desde el/u).should('be.visible');
    cy.get('ul[aria-labelledby="dining-tiers-title"] li').should('have.length', 2);

    // Adelantar el inicio mueve el primer tramo: el número de tramos no cambia.
    const earlier = `${String(startYear)}-08-25`;
    cy.get('#dining-data-start').clear();
    cy.get('#dining-data-start').type(earlier);
    cy.contains('button', texts.calendar.data.submit).click();
    cy.contains(texts.calendar.data.saved).should('be.visible');
    cy.get('ul[aria-labelledby="dining-tiers-title"] li').should('have.length', 2);
  });

  it('answers with the archive hint when the school already has an active calendar', () => {
    registerViaApi(uniqueAdmin());
    createWithProposal('6');

    cy.visit('/comedor/calendarios/nuevo');
    cy.get('#dining-name').clear();
    cy.get('#dining-name').type(`${proposal.name} B`);
    cy.get('#dining-price').type('6');
    cy.contains('button', texts.form.submit).click();

    cy.get('[role="alert"]').should('contain', texts.form.errors.alreadyActive);
    cy.contains('a', texts.form.errors.goToDining).should('have.attr', 'href', '/comedor');
  });

  it('archives the calendar, lists it as archived and lets the school create the next one', () => {
    registerViaApi(uniqueAdmin());
    createWithProposal('6');

    cy.contains('button', texts.calendar.archive.button).click();
    cy.get('[role="dialog"]').within(() => {
      cy.contains('button', texts.archiveModal.cancel).should('have.focus');
      // Con el curso ya empezado hay días de comedor sin lista y el botón pide archivar de todos modos.
      cy.contains(
        'button',
        new RegExp(`^(${texts.archiveModal.confirm}|${texts.archiveModal.confirmWithDays})$`, 'u'),
      ).click();
    });

    cy.location('pathname').should('equal', '/comedor');
    cy.contains(`Calendario «${proposal.name}» archivado`).should('be.visible');
    cy.contains(texts.list.empty).should('be.visible');
    cy.contains('[aria-labelledby="dining-archived-title"] a', texts.list.view).click();

    // Archivado: se ve igual pero sin controles de edición.
    cy.contains(texts.calendar.archivedBanner).should('be.visible');
    cy.contains(texts.status.archived).should('be.visible');
    cy.get('main button').should('not.exist');
    cy.get('main input').should('not.exist');

    // El siguiente calendario necesita otro nombre: el del archivado no se puede repetir.
    cy.visit('/comedor/calendarios/nuevo');
    cy.get('#dining-price').type('6');
    cy.contains('button', texts.form.submit).click();
    cy.get('#dining-name-error').should('contain', texts.fieldErrors.name.DUPLICATE);
    cy.get('#dining-name').clear();
    cy.get('#dining-name').type(`${proposal.name} B`);
    cy.contains('button', texts.form.submit).click();

    cy.location('pathname').should('match', /^\/comedor\/calendarios\/[0-9a-f-]{36}$/);
    cy.visit('/comedor');
    cy.contains('h3', `${proposal.name} B`).should('be.visible');
    cy.contains('[aria-labelledby="dining-archived-title"] h3', proposal.name).should('be.visible');
  });

  it('shows a member the text in /comedor and sends them away from the creation form', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    const memberEmail = admin.email.replace('comedor.', 'miembro.');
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

    cy.intercept('GET', '/api/dining/calendars*').as('dining');
    cy.contains('a', es.header.dining).click();
    cy.contains(texts.memberOnly).should('be.visible');
    cy.get('@dining.all').should('have.length', 0);

    cy.visit('/comedor/calendarios/nuevo');
    cy.location('pathname').should('equal', '/onboarding');
  });

  it('draws the grid at 360 px without horizontal scrolling and keeps every day pressable', () => {
    cy.viewport(360, 740);
    registerViaApi(uniqueAdmin());
    createWithProposal('6');

    expectNoHorizontalScroll();
    dayButton(SEPTEMBER_DAY).scrollIntoView();
    dayButton(SEPTEMBER_DAY).should('be.visible').click();
    dayButton(SEPTEMBER_DAY).should('have.attr', 'aria-pressed', 'true');
    cy.contains('button', texts.calendar.days.save).should('be.enabled');
    expectNoHorizontalScroll();
  });
});
