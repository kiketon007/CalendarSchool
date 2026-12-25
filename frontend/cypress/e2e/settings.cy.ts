import es from '../../src/i18n/es.json';

const PASSWORD = 'Secreta123!';
const APP_ORIGIN = 'http://localhost:4173';

/** Cada ejecución del E2E parte de una base vacía; los datos únicos evitan choques entre tests. */
const runId = Date.now();
let sequence = 0;
function uniqueAdmin() {
  sequence += 1;
  const id = `${runId}c${sequence}`;
  return {
    schoolName: `Colegio Configuracion ${id}`,
    email: `configuracion.${id}@example.com`,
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

/** Crea un miembro del colegio y deja su sesión en el navegador. */
function loginAsMember(admin: TestAdmin) {
  const email = admin.email.replace('configuracion.', 'miembro.');
  cy.task('createUser', { schoolEmail: admin.email, email, password: PASSWORD, role: 'MEMBER' });
  cy.request({
    method: 'POST',
    url: '/api/auth/login',
    headers: { Origin: APP_ORIGIN },
    body: { email, password: PASSWORD, captcha: { version: 'v3', token: 'e2e' } },
  });
}

const page = () => cy.get('[data-testid="settings-page"]');
const nameField = () => cy.get('#meal-type-name');
const addButton = () => page().contains('button', es.mealTypes.form.add);
const items = () => page().find(`ul[aria-labelledby="meal-types-title"] > li`);
const itemNames = () => page().find('[data-testid="meal-type-name"]');
const changeColorButton = (name: string) =>
  page().find(`button[aria-label="Cambiar color de ${name}"]`);
const colorDialog = () => cy.get('[role="dialog"]');
const colorOption = (name: string) => colorDialog().contains('label', name);
const VIEWPORTS_FOR_DEFAULT: [number, number][] = [
  [360, 740],
  [1280, 800],
];
const navigation = () => cy.get(`nav[aria-label="${es.header.navigation}"]`);

function expectNoHorizontalScroll() {
  cy.document().then((document) => {
    expect(document.documentElement.scrollWidth).to.be.at.most(
      document.documentElement.clientWidth,
    );
  });
}

describe('settings: meal types', () => {
  beforeEach(() => {
    cy.intercept('GET', '/api/meal-types').as('listMealTypes');
    cy.intercept('POST', '/api/meal-types').as('createMealType');
  });

  it('lets an administrator add meal types, shows them in order and rejects a duplicate', () => {
    registerViaApi(uniqueAdmin());
    cy.visit('/onboarding');

    navigation().contains('a', es.header.settings).click();

    cy.location('pathname').should('equal', '/configuracion');
    cy.wait('@listMealTypes').its('response.statusCode').should('equal', 200);
    page().find('h1').should('have.text', es.settings.title);
    page().contains('h2', es.mealTypes.title);
    page().should('contain', es.mealTypes.empty);

    nameField().type('Vegetariana');
    addButton().click();
    cy.wait('@createMealType').its('response.statusCode').should('equal', 201);
    page().should('contain', 'Tipo de comida «Vegetariana» añadido');
    nameField().should('have.value', '').and('have.focus');

    cy.focused().type('  halal ');
    addButton().click();
    cy.wait('@createMealType').its('response.statusCode').should('equal', 201);

    itemNames().then((names) => {
      expect([...names].map((name) => name.textContent)).to.deep.equal(['halal', 'Vegetariana']);
    });
    // El primer tipo creado recibe el primer color de la paleta y el segundo, el siguiente.
    items().eq(0).should('contain', 'Añil');
    items().eq(1).should('contain', 'Azul');
    page().should('contain', '2 tipos de comida');
    page().should('not.contain', es.mealTypes.empty);

    nameField().type('VEGETARIANA ');
    addButton().click();
    cy.wait('@createMealType').its('response.statusCode').should('equal', 409);
    page().should('contain', es.mealTypes.errors.alreadyExists);
    nameField().should('have.attr', 'aria-invalid', 'true').and('have.value', 'VEGETARIANA ');
    items().should('have.length', 2);

    cy.reload();
    cy.wait('@listMealTypes');
    items().should('have.length', 2);
    page().should('contain', 'Vegetariana').and('contain', 'halal');
    items().eq(0).should('contain', 'Añil');
  });

  it('changes the color of a meal type without being able to pick the one of another', () => {
    registerViaApi(uniqueAdmin());
    cy.visit('/configuracion');
    cy.wait('@listMealTypes');
    for (const name of ['Halal', 'Vegetariana']) {
      nameField().type(name);
      addButton().click();
      cy.wait('@createMealType').its('response.statusCode').should('equal', 201);
    }
    cy.intercept('PATCH', '/api/meal-types/*').as('changeColor');

    changeColorButton('Halal').click();

    colorDialog().should('contain', 'Color de Halal');
    colorDialog().contains('legend', es.mealTypes.color.legend);
    colorDialog().find('input#meal-type-color-blue').should('be.checked');
    colorDialog().find('input[type="radio"]').should('have.length', 12);
    // El color de «Vegetariana» (Añil) está en uso: deshabilitado y con quién lo usa.
    colorDialog().find('input#meal-type-color-indigo').should('be.disabled');
    colorDialog().should('contain', 'En uso: Vegetariana');

    colorOption('Naranja').click();
    colorDialog().contains('button', es.mealTypes.color.save).click();
    cy.wait('@changeColor').its('response.statusCode').should('equal', 200);

    colorDialog().should('not.exist');
    page().should('contain', 'Color de «Halal» cambiado a Naranja');
    items().eq(0).should('contain', 'Naranja');
    changeColorButton('Halal').should('have.focus');

    cy.reload();
    cy.wait('@listMealTypes');
    items().eq(0).should('contain', 'Naranja');
  });

  it('closes the color dialog with Escape without changing anything', () => {
    registerViaApi(uniqueAdmin());
    cy.visit('/configuracion');
    cy.wait('@listMealTypes');
    nameField().type('Halal');
    addButton().click();
    cy.wait('@createMealType');
    cy.intercept('PATCH', '/api/meal-types/*').as('changeColor');

    changeColorButton('Halal').click();
    colorOption('Rosa').click();
    cy.get('body').type('{esc}');

    colorDialog().should('not.exist');
    items().eq(0).should('contain', 'Azul');
    changeColorButton('Halal').should('have.focus');
    cy.get('@changeColor.all').should('have.length', 0);
  });

  it('answers 409 to a color another meal type already has when the API is called directly', () => {
    registerViaApi(uniqueAdmin());
    cy.visit('/configuracion');
    cy.wait('@listMealTypes');
    for (const name of ['Halal', 'Vegetariana']) {
      nameField().type(name);
      addButton().click();
      cy.wait('@createMealType');
    }
    cy.request({ method: 'POST', url: '/api/auth/refresh', headers: { Origin: APP_ORIGIN } })
      .its('body.data.session.accessToken')
      .then((token: string) => {
        const headers = { Authorization: `Bearer ${token}` };
        cy.request({ url: '/api/meal-types', headers })
          .its('body.data.mealTypes')
          .then((mealTypes: { id: string; name: string }[]) => {
            const halal = mealTypes.find(({ name }) => name === 'Halal');
            cy.request({
              method: 'PATCH',
              url: `/api/meal-types/${String(halal?.id)}`,
              headers,
              body: { color: 'indigo' },
              failOnStatusCode: false,
            }).then((response) => {
              const body = response.body as { error: { code: string } };
              expect(response.status).to.equal(409);
              expect(body.error.code).to.equal('MEAL_TYPE_COLOR_IN_USE');
            });
          });
      });
  });

  it('validates the name in the browser without sending anything', () => {
    registerViaApi(uniqueAdmin());
    cy.visit('/configuracion');
    cy.wait('@listMealTypes');

    addButton().click();

    page().should('contain', es.mealTypes.errors.REQUIRED);
    nameField().should('have.focus');
    cy.get('@createMealType.all').should('have.length', 0);
  });

  describe('the default meal type (US-CONFIG-MEALS_e)', () => {
    const defaultButton = (action: 'Marcar' | 'Quitar', name: string) =>
      page().find(`button[aria-label="${action} ${name} como predeterminado"]`);
    const defaultBadge = es.mealTypes.default.badge;

    beforeEach(() => {
      cy.intercept('PATCH', '/api/meal-types/*').as('patchMealType');
    });

    function addMealTypes(names: string[]) {
      for (const name of names) {
        nameField().type(name);
        addButton().click();
        cy.wait('@createMealType').its('response.statusCode').should('equal', 201);
      }
    }

    it('lets an administrator mark, move and remove the default, which survives a reload', () => {
      registerViaApi(uniqueAdmin());
      cy.visit('/configuracion');
      cy.wait('@listMealTypes');
      addMealTypes(['Vegetariana', 'Halal']);
      items().filter(`:contains("${defaultBadge}")`).should('have.length', 0);

      defaultButton('Marcar', 'Vegetariana').click();
      cy.wait('@patchMealType').then(({ request, response }) => {
        expect(request.body).to.deep.equal({ isDefault: true });
        expect(response?.statusCode).to.equal(200);
      });
      cy.contains('[role="status"]', '«Vegetariana» es ahora el tipo de comida predeterminado');
      defaultButton('Quitar', 'Vegetariana').should('have.focus');
      items()
        .filter(`:contains("${defaultBadge}")`)
        .should('have.length', 1)
        .and('contain', 'Vegetariana');

      defaultButton('Marcar', 'Halal').click();
      cy.wait('@patchMealType').its('response.statusCode').should('equal', 200);
      items()
        .filter(`:contains("${defaultBadge}")`)
        .should('have.length', 1)
        .and('contain', 'Halal');
      defaultButton('Marcar', 'Vegetariana').should('exist');

      cy.reload();
      cy.wait('@listMealTypes');
      items()
        .filter(`:contains("${defaultBadge}")`)
        .should('have.length', 1)
        .and('contain', 'Halal');

      defaultButton('Quitar', 'Halal').click();
      cy.wait('@patchMealType').then(({ request }) => {
        expect(request.body).to.deep.equal({ isDefault: false });
      });
      cy.contains('[role="status"]', '«Halal» ya no es el tipo de comida predeterminado');
      items().filter(`:contains("${defaultBadge}")`).should('have.length', 0);

      cy.reload();
      cy.wait('@listMealTypes');
      items().filter(`:contains("${defaultBadge}")`).should('have.length', 0);
    });

    it('shows a member the default through the API but does not let them mark it', () => {
      const admin = uniqueAdmin();
      registerViaApi(admin);
      cy.visit('/configuracion');
      cy.wait('@listMealTypes');
      addMealTypes(['Vegetariana']);
      defaultButton('Marcar', 'Vegetariana').click();
      cy.wait('@patchMealType').its('response.statusCode').should('equal', 200);
      loginAsMember(admin);

      cy.request({
        method: 'POST',
        url: '/api/auth/refresh',
        headers: { Origin: APP_ORIGIN },
      }).then((refreshed) => {
        const headers = {
          Authorization: `Bearer ${(refreshed.body as { data: { session: { accessToken: string } } }).data.session.accessToken}`,
        };
        cy.request({ url: '/api/meal-types', headers }).then((list) => {
          const { mealTypes } = (
            list.body as { data: { mealTypes: { id: string; isDefault: boolean }[] } }
          ).data;
          expect(mealTypes.map(({ isDefault }) => isDefault)).to.deep.equal([true]);
          cy.request({
            method: 'PATCH',
            url: `/api/meal-types/${mealTypes[0]?.id ?? ''}`,
            headers,
            body: { isDefault: false },
            failOnStatusCode: false,
          })
            .its('status')
            .should('equal', 403);
        });
      });
    });

    VIEWPORTS_FOR_DEFAULT.forEach(([width, height]) => {
      it(`keeps the buttons at 44 px and no horizontal scrolling at ${String(width)} px with a default marked`, () => {
        registerViaApi(uniqueAdmin());
        cy.viewport(width, height);
        cy.visit('/configuracion');
        cy.wait('@listMealTypes');
        const longName = 'a'.repeat(100);
        addMealTypes([longName]);

        defaultButton('Marcar', longName).invoke('outerHeight').should('be.at.least', 44);
        defaultButton('Marcar', longName).click();
        cy.wait('@patchMealType').its('response.statusCode').should('equal', 200);

        items().filter(`:contains("${defaultBadge}")`).should('have.length', 1);
        defaultButton('Quitar', longName).invoke('outerHeight').should('be.at.least', 44);
        expectNoHorizontalScroll();
      });
    });
  });

  it('reaches the page from the card of the home page', () => {
    registerViaApi(uniqueAdmin());
    cy.visit('/onboarding');

    cy.contains('[data-testid="onboarding-page"] a', es.onboarding.admin.settings.name).click();

    cy.location('pathname').should('equal', '/configuracion');
    cy.wait('@listMealTypes').its('response.statusCode').should('equal', 200);
    navigation().contains('a', es.header.settings).should('have.attr', 'aria-current', 'page');
  });

  it('shows a member neither the entry nor the card and sends them home from the address', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    loginAsMember(admin);

    cy.visit('/onboarding');

    navigation().should('not.contain', es.header.settings);
    cy.get('[data-testid="onboarding-page"]').should(
      'not.contain',
      es.onboarding.admin.settings.name,
    );

    cy.visit('/configuracion');

    cy.location('pathname').should('equal', '/onboarding');
    cy.get('@listMealTypes.all').should('have.length', 0);
  });

  it('lets a member read the meal types through the API, for the form of a student, but not create or recolor them', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    loginAsMember(admin);

    cy.request({ method: 'POST', url: '/api/auth/refresh', headers: { Origin: APP_ORIGIN } })
      .its('body.data.session.accessToken')
      .then((token: string) => {
        const headers = { Authorization: `Bearer ${token}` };
        cy.request({ url: '/api/meal-types', headers }).its('status').should('equal', 200);
        cy.request({
          method: 'POST',
          url: '/api/meal-types',
          headers,
          body: { name: 'Halal' },
          failOnStatusCode: false,
        })
          .its('status')
          .should('equal', 403);
        cy.request({
          method: 'PATCH',
          url: `/api/meal-types/${crypto.randomUUID()}`,
          headers,
          body: { color: 'red' },
          failOnStatusCode: false,
        })
          .its('status')
          .should('equal', 403);
      });
  });

  const VIEWPORTS: [number, number][] = [
    [360, 740],
    [1280, 800],
  ];

  VIEWPORTS.forEach(([width, height]) => {
    it(`has no horizontal scrolling at ${String(width)} px, even with a name of 100 characters without spaces`, () => {
      registerViaApi(uniqueAdmin());
      cy.viewport(width, height);
      cy.visit('/configuracion');
      cy.wait('@listMealTypes');

      nameField().type('a'.repeat(100));
      addButton().click();
      cy.wait('@createMealType').its('response.statusCode').should('equal', 201);

      items().should('have.length', 1);
      expectNoHorizontalScroll();
      addButton().invoke('outerHeight').should('be.at.least', 44);
      changeColorButton('a'.repeat(100)).invoke('outerHeight').should('be.at.least', 44);

      changeColorButton('a'.repeat(100)).click();
      colorDialog().should('be.visible');
      expectNoHorizontalScroll();
      colorDialog()
        .find('.cs-color-option')
        .first()
        .invoke('outerHeight')
        .should('be.at.least', 44);
    });
  });
});

describe('settings: Google Drive connection', () => {
  const section = () => cy.get('section[aria-labelledby="google-drive-title"]');
  const connectButton = () => section().contains('button', es.googleDrive.connect);

  beforeEach(() => {
    cy.intercept('GET', '/api/google-drive').as('getGoogleDrive');
    cy.intercept('POST', '/api/google-drive/authorization').as('authorize');
    cy.intercept('DELETE', '/api/google-drive').as('disconnect');
  });

  it('connects the account, comes back with the account and the folder and disconnects after confirming', () => {
    registerViaApi(uniqueAdmin());
    cy.visit('/configuracion');
    cy.wait('@getGoogleDrive').its('response.statusCode').should('equal', 200);
    section().should('contain', es.googleDrive.disconnected);

    connectButton().click();

    cy.wait('@authorize').its('response.statusCode').should('equal', 200);
    cy.location('pathname').should('equal', '/configuracion');
    cy.location('search').should('equal', '');
    cy.contains('[role="status"]', es.googleDrive.result.connected);
    section().should('contain', 'cuenta.falsa@example.com');
    section().contains('a', 'Carpeta de prueba').should('have.attr', 'target', '_blank');
    section().contains('button', es.googleDrive.changeFolder).should('be.visible');

    section().contains('button', es.googleDrive.disconnect).click();
    cy.get('[role="dialog"]').should('contain', es.googleDrive.confirmDisconnect.title);
    cy.get('[role="dialog"]').contains('button', es.googleDrive.confirmDisconnect.cancel).click();
    cy.get('[role="dialog"]').should('not.exist');
    section().should('contain', 'cuenta.falsa@example.com');

    section().contains('button', es.googleDrive.disconnect).click();
    cy.get('[role="dialog"]').contains('button', es.googleDrive.confirmDisconnect.confirm).click();

    cy.wait('@disconnect').its('response.statusCode').should('equal', 204);
    section().should('contain', es.googleDrive.disconnected);
    section().should('not.contain', 'cuenta.falsa@example.com');
  });

  it('changes the folder from a connected account', () => {
    registerViaApi(uniqueAdmin());
    cy.visit('/configuracion');
    connectButton().click();
    cy.contains('[role="status"]', es.googleDrive.result.connected);

    section().contains('button', es.googleDrive.changeFolder).click();

    cy.wait('@authorize').its('response.statusCode').should('equal', 200);
    cy.contains('[role="status"]', es.googleDrive.result.connected);
    section().should('contain', 'Carpeta de prueba');
  });

  it('shows the notice of an expired link when the return is repeated', () => {
    registerViaApi(uniqueAdmin());
    cy.visit('/configuracion');
    connectButton().click();
    cy.contains('[role="status"]', es.googleDrive.result.connected);

    cy.visit('/configuracion?googleDrive=expired');

    cy.contains('[role="status"]', es.googleDrive.result.expired);
    cy.location('search').should('equal', '');
  });

  it('does not offer the section to a member and answers 403 to the API', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    loginAsMember(admin);

    cy.visit('/configuracion');

    cy.location('pathname').should('equal', '/onboarding');
    cy.request({ url: '/api/google-drive', failOnStatusCode: false })
      .its('status')
      .should('be.oneOf', [401, 403]);
  });

  it('fits the section in a 360 px viewport without horizontal scroll', () => {
    registerViaApi(uniqueAdmin());
    cy.viewport(360, 740);
    cy.visit('/configuracion');
    connectButton().click();
    cy.contains('[role="status"]', es.googleDrive.result.connected);

    section().contains('button', es.googleDrive.disconnect).should('be.visible');
    expectNoHorizontalScroll();
  });
});
