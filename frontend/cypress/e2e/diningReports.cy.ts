import es from '../../src/i18n/es.json';

const PASSWORD = 'Secreta123!';
const texts = es.dining;
const report = texts.report;

/** Cada ejecución del E2E parte de una base vacía; los datos únicos evitan choques entre tests. */
const runId = Date.now();
let sequence = 0;
function uniqueAdmin() {
  sequence += 1;
  const id = `${runId}r${sequence}`;
  return {
    schoolName: `Colegio Informe ${id}`,
    email: `informe.${id}@example.com`,
    password: PASSWORD,
    municipalityCode: '46250',
    firstName: 'José María',
    lastName: 'García-López',
  };
}
type TestAdmin = ReturnType<typeof uniqueAdmin>;

function registerViaApi(admin: TestAdmin) {
  return cy.request({
    method: 'POST',
    url: '/api/auth/register',
    body: { ...admin, privacyPolicyAccepted: true, captcha: { version: 'v3', token: 'e2e' } },
  });
}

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

interface World {
  /** «Hoy» según el backend de E2E: el último día laborable. */
  today: string;
  calendarId: string;
  /** Dos días laborables anteriores a hoy: `listed` con las dos clases y `half` solo con la clase A. */
  listed: string;
  half: string;
  /** El día laborable anterior a los dos, sin ninguna lista. */
  missing: string;
  courseId: string;
  classA: string;
  classB: string;
  zoe: string;
  /** La cabecera con el access token del administrador, para preparar más datos por la API. */
  headers: { Authorization: string };
  /** El email del administrador: las tareas de Cypress que preparan datos lo usan para dar con el colegio. */
  schoolEmail: string;
}

/**
 * Un colegio con un curso de dos clases (A con Ana y Luis, B con Zoe) y un calendario que cubre hoy. El día
 * `listed` tiene lista de A (2 asistentes) y de B (1), el día `half` solo de A (1) y el día `missing` ninguna.
 */
function seedSchool(admin: TestAdmin, use: (world: World) => void) {
  withAccessToken((accessToken) => {
    const headers = { Authorization: `Bearer ${accessToken}` };
    cy.request({ url: '/api/dining/today', headers }).then((todayResponse) => {
      const today = (todayResponse.body as { data: { today: { date: string } } }).data.today.date;
      const half = previousWeekday(today);
      const listed = previousWeekday(half);
      const missing = previousWeekday(listed);
      cy.request({
        method: 'POST',
        url: '/api/courses',
        headers,
        body: { name: '1º Primaria', classes: [{ name: 'A' }, { name: 'B' }] },
      }).then((courseResponse) => {
        const course = (
          courseResponse.body as { data: { course: { id: string; classes: { id: string }[] } } }
        ).data.course;
        const [classA = '', classB = ''] = course.classes.map(({ id }) => id);
        // Alumnos con comedor y sin tipo de comida, anteriores a US-CONFIG-MEALS_f: la aplicación ya no deja
        // crearlos, así que los da la tarea `createLegacyStudent` (sin tocar el catálogo ni sus colores).
        const student = (firstName: string, lastName: string, classId: string) =>
          cy
            .task('createLegacyStudent', {
              schoolEmail: admin.email,
              courseId: course.id,
              classId,
              firstName,
              lastName,
            })
            .then((id) => id as string);
        student('Ana', 'Zapata', classA).then((ana) =>
          student('Luis', 'Abad', classA).then((luis) =>
            student('Zoe', 'López', classB).then((zoe) => {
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
                const calendarId = (calendarResponse.body as { data: { calendar: { id: string } } })
                  .data.calendar.id;
                const save = (classId: string, day: string, studentIds: string[]) =>
                  cy.request({
                    method: 'PUT',
                    url: `/api/dining/attendance/classes/${classId}/days/${day}`,
                    headers,
                    body: {
                      changes: studentIds.map((studentId) => ({ studentId, attended: true })),
                    },
                  });
                // El E2E crea las clases hoy: se llevan a antes del calendario para que se esperen los días pasados.
                cy.task('backdateClasses', {
                  schoolEmail: admin.email,
                  createdAt: `${addDays(today, -60)}T00:00:00Z`,
                });
                save(classA, listed, [ana, luis]);
                save(classB, listed, [zoe]);
                save(classA, half, [ana]);
                use({
                  today,
                  calendarId,
                  listed,
                  half,
                  missing,
                  courseId: course.id,
                  classA,
                  classB,
                  zoe,
                  headers,
                  schoolEmail: admin.email,
                });
              });
            }),
          ),
        );
      });
    });
  });
}

function signInAsMember(admin: TestAdmin) {
  const memberEmail = admin.email.replace('informe.', 'miembro.');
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

const attendees = () => cy.get('[data-testid="dining-report-attendees"]');
const cost = () => cy.get('[data-testid="dining-report-cost"]');
const notes = () => cy.get('[data-testid="dining-report-notes"]');

function expectNoHorizontalScroll() {
  cy.document().then((document) => {
    expect(document.documentElement.scrollWidth).to.be.at.most(
      document.documentElement.clientWidth,
    );
  });
}

/** Un alumno más del curso, en la clase dada. */
function addStudent(
  { courseId, headers }: World,
  classId: string,
  body: { firstName: string; lastName: string } & Record<string, unknown>,
) {
  return cy
    .request({
      method: 'POST',
      url: '/api/students',
      headers,
      body: { courseId, classId, ...body },
    })
    .then((response) => (response.body as { data: { student: { id: string } } }).data.student.id);
}
/**
 * Marta (con beca, tipo de comida y observaciones) y Pablo (sin comedor, añadido a mano) asisten el día
 * `listed`, junto a los alumnos que ya siembra `seedSchool`. El tipo lo da el catálogo del colegio y el
 * servidor le asigna el primer color libre.
 */
function seedMartaAndPablo(world: World, mealTypeName: string, use: () => void) {
  const { listed, classA, headers } = world;
  cy.request({ method: 'POST', url: '/api/meal-types', headers, body: { name: mealTypeName } })
    .then((mealType) =>
      addStudent(world, classA, {
        firstName: 'Marta',
        lastName: 'Beltrán',
        cafeteria: true,
        scholarship: true,
        mealTypeId: (mealType.body as { data: { mealType: { id: string } } }).data.mealType.id,
        observations: 'Sin cerdo',
      }),
    )
    .then((marta) =>
      addStudent(world, classA, {
        firstName: 'Pablo',
        lastName: 'Mora',
        cafeteria: false,
      }).then((pablo) => {
        // Pablo no tiene comedor: consta como añadido a mano ese día.
        cy.request({
          method: 'PUT',
          url: `/api/dining/attendance/classes/${classA}/days/${listed}`,
          headers,
          body: { changes: [marta, pablo].map((studentId) => ({ studentId, attended: true })) },
        });
        use();
      }),
    );
}

describe('dining reports', () => {
  it('shows a day with its classes, one of them without list, and the day as incomplete', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    seedSchool(admin, ({ calendarId, half }) => {
      cy.visit(`/comedor/calendarios/${calendarId}`);
      cy.contains('a', 'Informes').click();
      cy.location('pathname').should('equal', `/comedor/calendarios/${calendarId}/informe`);
      // US-COMEDOR-10: el informe se llama «Informes» y el nombre antiguo no aparece.
      cy.get('h1').should('have.text', 'Informes');
      cy.contains('Recuentos y coste').should('not.exist');

      cy.visit(`/comedor/calendarios/${calendarId}/informe?vista=dia&fecha=${half}`);
      cy.contains(report.status.INCOMPLETE).should('be.visible');
      attendees().should('have.text', '1');
      cost().should('contain', '6,50');
      cy.contains('li', '1º Primaria · A').should('contain', report.day.listed);
      cy.contains('li', '1º Primaria · B').should('contain', report.day.notListed);
    });
  });

  it('shows the month with a day without list and the registered cost with its warning', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    seedSchool(admin, ({ calendarId, missing }) => {
      cy.visit(`/comedor/calendarios/${calendarId}/informe?vista=mes&mes=${missing.slice(0, 7)}`);

      cy.get('table').first().should('be.visible');
      cy.contains('td', report.status.NO_LIST).should('exist');
      notes().should('contain', 'sin lista');
      cy.contains('table', '1º Primaria · A').should('be.visible');
    });
  });

  it('shows the whole calendar and exports the report to HTML with the same figures', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    seedSchool(admin, ({ calendarId, today }) => {
      cy.visit(`/comedor/calendarios/${calendarId}/informe?vista=calendario`);
      attendees().should('have.text', '4');
      // Los días van dentro de sus meses: se abren todos para ver sus estados.
      cy.get('button[aria-label^="Ver los días de"]').each(($button) => {
        cy.wrap($button).click();
      });
      cy.contains('td', report.status.COMPLETE).should('exist');
      cy.contains('td', report.status.INCOMPLETE).should('exist');
      cy.contains('td', report.status.NO_LIST).should('exist');
      // 3 asistentes el día completo y 1 el incompleto, a 6,50.
      cost().should('contain', '26,00');

      cy.task('deleteDownloads');
      cy.contains('button', report.export.button).click();
      cy.readFile(
        `${Cypress.config('downloadsFolder')}/informe-comedor-curso-${runId}-${String(sequence)}-${addDays(today, -40)}_${addDays(today, 200)}.html`,
      ).then((html: string) => {
        expect(html).to.contain('<!doctype html>');
        expect(html).to.contain('@page { size: A4');
        expect(html).to.contain('26,00');
        expect(html).to.not.contain('<button');
        // US-COMEDOR-10: el documento es un informe, en singular, y no lleva el nombre antiguo.
        expect(html).to.match(/<title>Informe del comedor · /u);
        expect(html).to.not.contain('Recuentos y coste');
        // US-COMEDOR-7: el documento del calendario va por meses, sin filas de días.
        expect(html).to.contain(`<caption>${report.months.title}</caption>`);
        expect(html).to.contain(`<caption>${report.tables.classesTitle}</caption>`);
        expect(html).to.not.contain(`<caption>${report.tables.daysTitle}</caption>`);
      });
    });
  });

  it('exports a day without repeating the «Classes» table', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    seedSchool(admin, ({ calendarId, listed }) => {
      cy.visit(`/comedor/calendarios/${calendarId}/informe?vista=dia&fecha=${listed}`);
      attendees().should('have.text', '3');

      cy.task('deleteDownloads');
      cy.contains('button', report.export.button).click();
      cy.readFile(
        `${Cypress.config('downloadsFolder')}/informe-comedor-curso-${runId}-${String(sequence)}-${listed}.html`,
      ).then((html: string) => {
        expect(html).to.contain(`<caption>${report.day.title}</caption>`);
        expect(html).to.contain(`<caption>${report.tables.daysTitle}</caption>`);
        expect(html).to.contain('19,50');
        expect(html).to.not.contain(`<caption>${report.tables.classesTitle}</caption>`);
      });
    });
  });

  it('exports a day without dining with the text of the screen and no tables', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    seedSchool(admin, ({ calendarId, today }) => {
      // El primer sábado anterior a hoy, dentro del periodo del calendario.
      let saturday = addDays(today, -1);
      while (new Date(`${saturday}T00:00:00Z`).getUTCDay() !== 6) {
        saturday = addDays(saturday, -1);
      }
      cy.visit(`/comedor/calendarios/${calendarId}/informe?vista=dia&fecha=${saturday}`);
      cy.contains(report.tables.noDays).should('be.visible');

      cy.task('deleteDownloads');
      cy.contains('button', report.export.button).click();
      cy.readFile(
        `${Cypress.config('downloadsFolder')}/informe-comedor-curso-${runId}-${String(sequence)}-${saturday}.html`,
      ).then((html: string) => {
        expect(html).to.contain(report.tables.noDays);
        expect(html).to.not.contain('<table');
      });
    });
  });

  describe('the students of a class of the day', () => {
    const toggle = (name: string) => cy.get(`button[aria-label="Ver alumnos de ${name}"]`);

    it('expands a class with its students in order, the meal type over its color and no scholarship, folds it and opens two at once', () => {
      const admin = uniqueAdmin();
      registerViaApi(admin);
      seedSchool(admin, (world) => {
        const { calendarId, listed } = world;
        seedMartaAndPablo(world, 'Vegetariana', () => {
          cy.visit(`/comedor/calendarios/${calendarId}/informe?vista=dia&fecha=${listed}`);

          toggle('1º Primaria A').should('have.attr', 'aria-expanded', 'false').click();
          toggle('1º Primaria A').should('have.attr', 'aria-expanded', 'true');
          cy.contains('4 asistentes').should('be.visible');
          cy.get('ul[aria-label="Alumnos de 1º Primaria A"] > li').then(($items) => {
            const names = [...$items].map((item) => item.textContent ?? '');
            expect(names).to.have.length(4);
            expect(names[0]).to.contain('Abad, Luis');
            expect(names[1]).to.contain('Beltrán, Marta');
            expect(names[1]).to.contain('Vegetariana');
            expect(names[1]).to.contain('Sin cerdo');
            expect(names[2]).to.contain('Mora, Pablo');
            expect(names[2]).to.contain(texts.report.classList.added);
            expect(names[3]).to.contain('Zapata, Ana');
            // US-COMEDOR-12: la beca ya no se muestra, aunque Marta la tenga.
            expect(names.join(' ')).to.not.contain('Beca');
          });
          // El tipo es un chip con el fondo de su color y solo lo tiene quien tiene tipo.
          cy.contains('ul[aria-label="Alumnos de 1º Primaria A"] li', 'Beltrán, Marta')
            .find('.cs-meal-type-chip')
            .should('have.text', 'Vegetariana')
            .and('have.css', 'background-color')
            .and('not.equal', 'rgba(0, 0, 0, 0)');
          cy.get('ul[aria-label="Alumnos de 1º Primaria A"] .cs-meal-type-chip').should(
            'have.length',
            1,
          );

          toggle('1º Primaria A').click();
          toggle('1º Primaria A').should('have.attr', 'aria-expanded', 'false');
          cy.contains('Abad, Luis').should('not.be.visible');
          toggle('1º Primaria A').click();
          toggle('1º Primaria B').click();
          toggle('1º Primaria A').should('have.attr', 'aria-expanded', 'true');
          toggle('1º Primaria B').should('have.attr', 'aria-expanded', 'true');
          cy.contains('López, Zoe').should('be.visible');
          cy.contains('Abad, Luis').should('be.visible');
        });
      });
    });

    it('exports the meal type over its color, without the scholarship, and fits 360 px with a long name', () => {
      cy.viewport(360, 740);
      const admin = uniqueAdmin();
      registerViaApi(admin);
      seedSchool(admin, (world) => {
        const { calendarId, listed } = world;
        const longName = `Dieta${'a'.repeat(60)}`;
        seedMartaAndPablo(world, longName, () => {
          cy.visit(`/comedor/calendarios/${calendarId}/informe?vista=dia&fecha=${listed}`);
          toggle('1º Primaria A').click();
          cy.contains('Beltrán, Marta').should('be.visible');
          expectNoHorizontalScroll();

          cy.task('deleteDownloads');
          cy.get('button[aria-label="Exportar la lista de 1º Primaria A"]').click();
          cy.readFile(
            `${Cypress.config('downloadsFolder')}/lista-comedor-1o-primaria-a-${listed}.html`,
          ).then((html: string) => {
            expect(html).to.match(
              new RegExp(
                `<td><span class="meal-type" style="background-color: #[0-9a-f]{6}; color: #[0-9a-f]{6}; border-color: #[0-9a-f]{6};">${longName}</span></td>`,
                'iu',
              ),
            );
            expect(html).to.contain('print-color-adjust: exact');
            expect(html).to.contain(texts.report.classList.added);
            expect(html).to.not.contain('Beca');
          });
        });
      });
    });

    it('says that no student has eaten in a list without attendees and offers no button without a list', () => {
      const admin = uniqueAdmin();
      registerViaApi(admin);
      seedSchool(admin, ({ calendarId, half, classB, zoe, headers }) => {
        cy.visit(`/comedor/calendarios/${calendarId}/informe?vista=dia&fecha=${half}`);
        cy.contains('li', '1º Primaria · B').should('contain', report.day.notListed);
        toggle('1º Primaria B').should('not.exist');

        // B guarda su lista de ese día sin ningún asistente.
        cy.request({
          method: 'PUT',
          url: `/api/dining/attendance/classes/${classB}/days/${half}`,
          headers,
          body: { changes: [{ studentId: zoe, attended: false }] },
        });
        cy.reload();
        toggle('1º Primaria B').click();
        cy.contains(report.classList.empty).should('be.visible');
        cy.get('button[aria-label="Exportar la lista de 1º Primaria B"]').should('not.exist');
      });
    });

    it('exports the list of only one class to HTML', () => {
      const admin = uniqueAdmin();
      registerViaApi(admin);
      seedSchool(admin, ({ calendarId, listed }) => {
        cy.visit(`/comedor/calendarios/${calendarId}/informe?vista=dia&fecha=${listed}`);
        toggle('1º Primaria A').click();
        cy.contains('Zapata, Ana').should('be.visible');

        cy.task('deleteDownloads');
        cy.get('button[aria-label="Exportar la lista de 1º Primaria A"]').click();
        cy.readFile(
          `${Cypress.config('downloadsFolder')}/lista-comedor-1o-primaria-a-${listed}.html`,
        ).then((html: string) => {
          expect(html).to.contain('<!doctype html>');
          expect(html).to.contain('@page { size: A4');
          expect(html).to.contain(`Calendario: Curso ${runId}-${String(sequence)}`);
          expect(html).to.contain('1º Primaria A');
          expect(html).to.contain('Zapata, Ana');
          expect(html).to.contain('Abad, Luis');
          expect(html).to.not.contain('López, Zoe');
          expect(html).to.not.match(/<script|<button/u);
        });
      });
    });
  });

  describe('the calendar tab by month', () => {
    const monthName = (day: string) =>
      new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
        new Date(`${day.slice(0, 7)}-01T00:00:00Z`),
      );
    const monthToggle = (day: string) =>
      cy.get(`button[aria-label="Ver los días de ${monthName(day)}"]`);

    it('shows the months folded with their notes, and expands and folds them', () => {
      const admin = uniqueAdmin();
      registerViaApi(admin);
      seedSchool(admin, ({ calendarId, listed, missing, today }) => {
        cy.visit(`/comedor/calendarios/${calendarId}/informe?vista=calendario`);

        cy.get('button[aria-label^="Ver los días de"]').each(($button) => {
          expect($button).to.have.attr('aria-expanded', 'false');
        });
        cy.contains('td', report.status.COMPLETE).should('not.exist');
        cy.contains(
          'tr',
          monthName(missing).replace(/^./u, (first) => first.toUpperCase()),
        ).should('contain', 'sin lista');
        cy.contains(
          'tr',
          monthName(today).replace(/^./u, (first) => first.toUpperCase()),
        ).should('contain', report.months.upToToday);

        monthToggle(listed).click();
        monthToggle(listed).should('have.attr', 'aria-expanded', 'true');
        cy.contains('td', report.status.COMPLETE).should('be.visible');
        // Un segundo mes abierto a la vez (el de hoy, si no es el mismo; si no, el del día sin lista).
        const other = [today, missing].find((day) => day.slice(0, 7) !== listed.slice(0, 7));
        if (other !== undefined) {
          monthToggle(other).click();
          monthToggle(other).should('have.attr', 'aria-expanded', 'true');
          monthToggle(listed).should('have.attr', 'aria-expanded', 'true');
        }

        monthToggle(listed).click();
        monthToggle(listed).should('have.attr', 'aria-expanded', 'false');
      });
    });

    it('keeps the month tab with its days and folds the months when coming back', () => {
      const admin = uniqueAdmin();
      registerViaApi(admin);
      seedSchool(admin, ({ calendarId, missing }) => {
        cy.visit(`/comedor/calendarios/${calendarId}/informe?vista=calendario`);
        monthToggle(missing).click();
        monthToggle(missing).should('have.attr', 'aria-expanded', 'true');

        cy.get('.nav-tabs').contains('a', report.tabs.month).click();
        cy.contains('td', report.status.NO_LIST).should('exist');
        cy.get('button[aria-label^="Ver los días de"]').should('not.exist');
        cy.get('.nav-tabs').contains('a', report.tabs.calendar).click();

        cy.location('search').should('equal', '?vista=calendario');
        cy.get('button[aria-label^="Ver los días de"]').each(($button) => {
          expect($button).to.have.attr('aria-expanded', 'false');
        });
      });
    });

    it('draws the months as cards at 360 px without horizontal scrolling', () => {
      cy.viewport(360, 740);
      const admin = uniqueAdmin();
      registerViaApi(admin);
      seedSchool(admin, ({ calendarId, missing }) => {
        cy.visit(`/comedor/calendarios/${calendarId}/informe?vista=calendario`);

        cy.get('table').should('not.exist');
        monthToggle(missing).click();
        cy.contains('li', report.status.NO_LIST).should('be.visible');
        expectNoHorizontalScroll();
      });
    });
  });

  describe('attendees by meal type of a day', () => {
    const mealTypes = texts.report.mealTypes;

    /**
     * Cuatro alumnos de la clase A que asisten el día sin listas: dos con «Vegetariana», uno con «Sin gluten» y
     * uno sin tipo. Los colores los asigna el servidor, el primero libre: «Vegetariana» azul y «Sin gluten» índigo.
     */
    function seedMealTypes(
      { classA, courseId, headers, schoolEmail }: World,
      day: string,
      use: () => void,
    ) {
      const create = (name: string) =>
        cy
          .request({ method: 'POST', url: '/api/meal-types', headers, body: { name } })
          .then(
            (response) =>
              (response.body as { data: { mealType: { id: string } } }).data.mealType.id,
          );
      const student = (firstName: string, mealTypeId: string | null) =>
        mealTypeId === null
          ? // Sin tipo: un alumno de comedor anterior a US-CONFIG-MEALS_f, que la aplicación ya no deja crear.
            cy
              .task('createLegacyStudent', {
                schoolEmail,
                courseId,
                classId: classA,
                firstName,
                lastName: 'Tipo',
              })
              .then((id) => id as string)
          : cy
              .request({
                method: 'POST',
                url: '/api/students',
                headers,
                body: {
                  firstName,
                  lastName: 'Tipo',
                  courseId,
                  classId: classA,
                  cafeteria: true,
                  scholarship: false,
                  mealTypeId,
                },
              })
              .then(
                (response) =>
                  (response.body as { data: { student: { id: string } } }).data.student.id,
              );
      create('Vegetariana').then((vegetarian) =>
        create('Sin gluten').then((glutenFree) =>
          student('Vera', vegetarian).then((vera) =>
            student('Vicente', vegetarian).then((vicente) =>
              student('Gael', glutenFree).then((gael) =>
                student('Nuria', null).then((nuria) => {
                  cy.request({
                    method: 'PUT',
                    url: `/api/dining/attendance/classes/${classA}/days/${day}`,
                    headers,
                    body: {
                      changes: [vera, vicente, gael, nuria].map((studentId) => ({
                        studentId,
                        attended: true,
                      })),
                    },
                  });
                  use();
                }),
              ),
            ),
          ),
        ),
      );
    }

    it('shows the attendees of the day by meal type on their colors, and they add up to the total', () => {
      const admin = uniqueAdmin();
      registerViaApi(admin);
      seedSchool(admin, (world) => {
        seedMealTypes(world, world.missing, () => {
          cy.visit(
            `/comedor/calendarios/${world.calendarId}/informe?vista=dia&fecha=${world.missing}`,
          );

          attendees().should('have.text', '4');
          cy.get('[data-testid="dining-report-meal-types"] li').should('have.length', 3);
          cy.contains('li', 'Sin gluten').should('contain', '1');
          cy.contains('li', 'Sin gluten')
            .find('.cs-meal-type-chip')
            .should('have.css', 'background-color', 'rgb(214, 212, 248)');
          cy.contains('li', 'Vegetariana').should('contain', '2');
          cy.contains('li', 'Vegetariana')
            .find('.cs-meal-type-chip')
            .should('have.css', 'background-color', 'rgb(207, 226, 255)');
          cy.contains('li', mealTypes.none).should('contain', '1');
          cy.contains('li', mealTypes.none).find('.cs-meal-type-chip').should('not.exist');
          cy.contains('h2', mealTypes.title).should('be.visible');
        });
      });
    });

    it('exports the same table and is not shown in the month or without dining', () => {
      const admin = uniqueAdmin();
      registerViaApi(admin);
      seedSchool(admin, (world) => {
        seedMealTypes(world, world.missing, () => {
          cy.visit(
            `/comedor/calendarios/${world.calendarId}/informe?vista=dia&fecha=${world.missing}`,
          );
          attendees().should('have.text', '4');

          cy.task('deleteDownloads');
          cy.contains('button', report.export.button).click();
          cy.readFile(
            `${Cypress.config('downloadsFolder')}/informe-comedor-curso-${runId}-${String(sequence)}-${world.missing}.html`,
          ).then((html: string) => {
            expect(html).to.contain(`<caption>${mealTypes.title}</caption>`);
            expect(html).to.contain('Sin gluten');
            expect(html).to.contain('Vegetariana');
            expect(html).to.contain(mealTypes.none);
            expect(html).to.contain('print-color-adjust: exact');
          });

          cy.visit(
            `/comedor/calendarios/${world.calendarId}/informe?vista=mes&mes=${world.missing.slice(0, 7)}`,
          );
          cy.contains('button', report.export.button).should('be.visible');
          cy.contains(mealTypes.title).should('not.exist');

          // Un sábado no tiene comedor: el informe dice que no hay días y no ofrece el bloque.
          let saturday = world.missing;
          while (new Date(`${saturday}T00:00:00Z`).getUTCDay() !== 6) {
            saturday = addDays(saturday, 1);
          }
          cy.visit(`/comedor/calendarios/${world.calendarId}/informe?vista=dia&fecha=${saturday}`);
          cy.contains(report.tables.noDays).should('be.visible');
          cy.contains(mealTypes.title).should('not.exist');
        });
      });
    });

    it('says there are no attendees on a day of dining without lists', () => {
      const admin = uniqueAdmin();
      registerViaApi(admin);
      seedSchool(admin, ({ calendarId, missing }) => {
        cy.visit(`/comedor/calendarios/${calendarId}/informe?vista=dia&fecha=${missing}`);

        cy.contains('h2', mealTypes.title).should('be.visible');
        cy.contains(mealTypes.empty).should('be.visible');
      });
    });

    it('draws the section at 360 px without horizontal scrolling', () => {
      cy.viewport(360, 740);
      const admin = uniqueAdmin();
      registerViaApi(admin);
      seedSchool(admin, (world) => {
        seedMealTypes(world, world.missing, () => {
          cy.visit(
            `/comedor/calendarios/${world.calendarId}/informe?vista=dia&fecha=${world.missing}`,
          );

          cy.get('[data-testid="dining-report-meal-types"] li').should('have.length', 3);
          expectNoHorizontalScroll();
        });
      });
    });
  });

  describe('the attendance grid of a class in the month', () => {
    const toggle = (name: string) => cy.get(`button[aria-label="Ver la asistencia de ${name}"]`);

    /** La fila de un alumno de la cuadrícula, por su nombre. */
    const studentRow = (name: string) =>
      cy.contains('.cs-month-grid th[scope="row"]', name).parent('tr');

    it('opens the grid of a class with the marks, the color of the meal type, the totals of the report and the days without list', () => {
      const admin = uniqueAdmin();
      registerViaApi(admin);
      seedSchool(admin, (world) => {
        const { calendarId, listed, half, missing } = world;
        seedMartaAndPablo(world, 'Vegetariana', () => {
          cy.visit(
            `/comedor/calendarios/${calendarId}/informe?vista=mes&mes=${listed.slice(0, 7)}`,
          );

          toggle('1º Primaria A').should('have.attr', 'aria-expanded', 'false').click();
          toggle('1º Primaria A').should('have.attr', 'aria-expanded', 'true');
          cy.get('.cs-month-grid caption').should('contain', '1º Primaria · A: asistencia de');

          // Los alumnos que comieron, por apellidos: Ana come dos días y los demás uno.
          cy.get('.cs-month-grid tbody th[scope="row"]').then(($names) => {
            const names = [...$names].map((name) => name.textContent ?? '');
            expect(names).to.have.length(4);
            expect(names[0]).to.contain('Abad, Luis');
            expect(names[1]).to.contain('Beltrán, Marta');
            expect(names[1]).to.contain('Vegetariana');
            expect(names[2]).to.contain('Mora, Pablo');
            expect(names[3]).to.contain('Zapata, Ana');
          });
          // Ana come dos días, salvo que el mes termine entre ellos y el otro caiga en el mes siguiente.
          studentRow('Zapata, Ana')
            .find('td')
            .last()
            .should('have.text', half.slice(0, 7) === listed.slice(0, 7) ? '2' : '1');
          studentRow('Abad, Luis').find('td').last().should('have.text', '1');
          studentRow('Beltrán, Marta')
            .find('.visually-hidden')
            .filter(`:contains("${report.classMonth.attended}")`)
            .should('have.length', 1);

          // De Marta, el color de su tipo solo está en la celda del nombre y en la de su «x»; la de Luis, ninguno.
          studentRow('Beltrán, Marta')
            .find('th[scope="row"]')
            .should('not.have.css', 'background-color', 'rgba(0, 0, 0, 0)');
          studentRow('Beltrán, Marta')
            .find('td')
            .each(($cell, index, $cells) => {
              const marked = $cell.find('.visually-hidden').length > 0;
              const color = getComputedStyle($cell[0]).backgroundColor;
              if (marked) {
                expect(color).to.not.equal('rgba(0, 0, 0, 0)');
              } else {
                // Los días sin «x» y el total no llevan color.
                expect(color, `celda ${String(index)} de ${String($cells.length)}`).to.equal(
                  'rgba(0, 0, 0, 0)',
                );
              }
            });
          studentRow('Abad, Luis')
            .find('td')
            .first()
            .should('have.css', 'background-color', 'rgba(0, 0, 0, 0)');

          // El día anterior a los dos con lista no tiene ninguna y se marca como texto, con su leyenda (si cae
          // en el mismo mes).
          if (missing.slice(0, 7) === listed.slice(0, 7)) {
            cy.contains('.cs-month-grid th[scope="col"]', report.classMonth.noListMark).should(
              'exist',
            );
            cy.contains('.cs-month-grid th[scope="col"]', report.classMonth.noListFull).should(
              'exist',
            );
          }
          cy.contains(report.classMonth.legend).should('exist');

          // El total de la clase en la cuadrícula es el de la tabla «Clases» del informe.
          cy.get('.cs-month-grid tfoot td')
            .last()
            .invoke('text')
            .then((total) => {
              cy.contains(
                'table[aria-labelledby="dining-report-classes-title"] th',
                '1º Primaria · A',
              )
                .siblings('td')
                .first()
                .should('have.text', total);
            });

          // Plegarla la oculta sin volver a pedirla; otra clase se abre a la vez.
          toggle('1º Primaria A').click();
          cy.get('.cs-month-grid').should('not.be.visible');
          toggle('1º Primaria B').click();
          cy.get('.cs-month-grid').should('be.visible');
        });
      });
    });

    it('is a card at 360 px whose grid scrolls inside its container with the column of the students fixed', () => {
      cy.viewport(360, 740);
      const admin = uniqueAdmin();
      registerViaApi(admin);
      seedSchool(admin, (world) => {
        const { calendarId, listed } = world;
        seedMartaAndPablo(world, 'Vegetariana', () => {
          cy.visit(
            `/comedor/calendarios/${calendarId}/informe?vista=mes&mes=${listed.slice(0, 7)}`,
          );

          toggle('1º Primaria A').click();
          cy.contains('.cs-month-grid th[scope="row"]', 'Beltrán, Marta').should('be.visible');
          expectNoHorizontalScroll();
          cy.get('.cs-month-grid').then(($grid) => {
            expect($grid[0]?.scrollWidth).to.be.greaterThan($grid[0]?.clientWidth ?? 0);
          });
          cy.get('.cs-month-grid tbody th[scope="row"]')
            .first()
            .should('have.css', 'position', 'sticky');
          toggle('1º Primaria A').should('have.css', 'min-height');
        });
      });
    });
  });

  describe('the retouches of the report (US-COMEDOR-14 to 18)', () => {
    /** El borde derecho de la celda que se pasa y el de la fija, para comprobar la cuadrícula completa. */
    const borderWidth = ($cell: JQuery<HTMLElement>, side: 'Top' | 'Right' | 'Bottom' | 'Left') =>
      getComputedStyle($cell[0]).getPropertyValue(`border-${side.toLowerCase()}-width`);

    it('shows the totals by meal type next to their type and the type in the line of the name', () => {
      const admin = uniqueAdmin();
      registerViaApi(admin);
      seedSchool(admin, (world) => {
        const { calendarId, listed } = world;
        seedMartaAndPablo(world, 'Vegetariana', () => {
          cy.visit(`/comedor/calendarios/${calendarId}/informe?vista=dia&fecha=${listed}`);

          cy.contains('h2', report.mealTypes.title).should('be.visible');
          cy.contains(report.mealTypes.title).should('contain', 'Totales por tipo de comida');
          cy.contains('Por tipo de comida').should('not.exist');
          // La cifra queda pegada al chip: a menos de un espacio pequeño y lejos del borde derecho de la tarjeta.
          cy.contains('[data-testid="dining-report-meal-types"] li', 'Vegetariana').then(($row) => {
            const chip = $row.find('.cs-meal-type-chip')[0];
            const figure = $row.find('.fw-semibold')[0];
            const gap = figure.getBoundingClientRect().left - chip.getBoundingClientRect().right;
            expect(gap).to.be.within(0, 24);
            const card = $row.closest('section')[0];
            expect(
              card.getBoundingClientRect().right - figure.getBoundingClientRect().right,
            ).to.be.greaterThan(100);
          });

          // El tipo de cada alumno, en la misma línea que su nombre.
          cy.get('button[aria-label="Ver alumnos de 1º Primaria A"]').click();
          cy.contains('ul[aria-label="Alumnos de 1º Primaria A"] li', 'Beltrán, Marta').then(
            ($item) => {
              const name = $item.find('span.fw-semibold')[0];
              const chip = $item.find('.cs-meal-type-chip')[0];
              const nameBox = name.getBoundingClientRect();
              const chipBox = chip.getBoundingClientRect();
              expect(Math.abs(nameBox.top - chipBox.top)).to.be.lessThan(12);
              expect(chipBox.left).to.be.greaterThan(nameBox.right - 1);
            },
          );
          // Las observaciones siguen debajo.
          cy.contains('ul[aria-label="Alumnos de 1º Primaria A"] li', 'Beltrán, Marta')
            .find('.text-break')
            .contains('Sin cerdo')
            .then(($observations) => {
              cy.contains('ul[aria-label="Alumnos de 1º Primaria A"] li', 'Beltrán, Marta')
                .find('.cs-meal-type-chip')
                .then(($chip) => {
                  expect($observations[0]?.getBoundingClientRect().top).to.be.greaterThan(
                    $chip[0].getBoundingClientRect().bottom - 1,
                  );
                });
            });
        });
      });
    });

    it('puts «Clases» first in «Mes», draws every border of the grid and exports it to CSV', () => {
      const admin = uniqueAdmin();
      registerViaApi(admin);
      seedSchool(admin, (world) => {
        const { calendarId, listed } = world;
        const month = listed.slice(0, 7);
        seedMartaAndPablo(world, 'Vegetariana', () => {
          cy.visit(`/comedor/calendarios/${calendarId}/informe?vista=mes&mes=${month}`);

          // «Clases» antes que «Días de comedor».
          cy.contains('h2', report.tables.classesTitle).then(($classes) => {
            cy.contains('h2', report.tables.daysTitle).then(($days) => {
              expect($classes[0]?.getBoundingClientRect().top).to.be.lessThan(
                ($days[0] as HTMLElement).getBoundingClientRect().top,
              );
            });
          });

          cy.get('button[aria-label="Ver la asistencia de 1º Primaria A"]').click();
          cy.get('.cs-month-grid caption').should('contain', 'asistencia de');

          // Todos los bordes: cada celda lleva los cuatro (el izquierdo y el superior, en la primera columna y la cabecera).
          cy.get('.cs-month-grid td').each(($cell) => {
            expect(borderWidth($cell, 'Right')).to.equal('1px');
            expect(borderWidth($cell, 'Bottom')).to.equal('1px');
          });
          cy.get('.cs-month-grid thead th').each(($cell) => {
            expect(borderWidth($cell, 'Top')).to.equal('1px');
            expect(borderWidth($cell, 'Right')).to.equal('1px');
            expect(borderWidth($cell, 'Bottom')).to.equal('1px');
          });
          cy.get('.cs-month-grid .cs-month-grid-student').each(($cell) => {
            expect(borderWidth($cell, 'Left')).to.equal('1px');
          });

          // El CSV de la clase.
          cy.task('deleteDownloads');
          cy.get('button[aria-label="Exportar la asistencia de 1º Primaria A a CSV"]').click();
          cy.readFile(
            `${Cypress.config('downloadsFolder')}/asistencia-comedor-1o-primaria-a-${month}.csv`,
          ).then((csv: string) => {
            expect(csv.startsWith('\uFEFF')).to.equal(true);
            const lines = csv.replace('\uFEFF', '').split('\r\n');
            expect(lines[0]).to.match(/^Alumno;Tipo de comida;\d{4}-\d{2}-\d{2};/u);
            expect(lines[0]?.endsWith(';Días')).to.equal(true);
            expect(lines[1]).to.match(/^Estado;;/u);
            expect(lines.some((line) => line.startsWith('"Beltrán, Marta";Vegetariana;'))).to.equal(
              true,
            );
            expect(lines.some((line) => line.startsWith('"Mora, Pablo";;'))).to.equal(true);
            const marta = lines.find((line) => line.startsWith('"Beltrán, Marta"')) ?? '';
            expect(marta.split(';').filter((cell) => cell === 'x')).to.have.length(1);
            expect(lines.some((line) => line.startsWith('Asistentes;;'))).to.equal(true);
            expect(lines.at(-1)).to.equal('');
          });
        });
      });
    });

    it('keeps the page without horizontal scroll at 360 px in «Día» and in «Mes», with the fixed column bordered', () => {
      cy.viewport(360, 740);
      const admin = uniqueAdmin();
      registerViaApi(admin);
      seedSchool(admin, (world) => {
        const { calendarId, listed } = world;
        seedMartaAndPablo(world, `Dieta${'a'.repeat(60)}`, () => {
          cy.visit(`/comedor/calendarios/${calendarId}/informe?vista=dia&fecha=${listed}`);
          cy.contains('h2', report.mealTypes.title).should('be.visible');
          cy.get('button[aria-label="Ver alumnos de 1º Primaria A"]').click();
          cy.contains('Beltrán, Marta').should('be.visible');
          expectNoHorizontalScroll();

          cy.visit(
            `/comedor/calendarios/${calendarId}/informe?vista=mes&mes=${listed.slice(0, 7)}`,
          );
          cy.get('button[aria-label="Ver la asistencia de 1º Primaria A"]').click();
          cy.contains('.cs-month-grid th[scope="row"]', 'Beltrán, Marta').should('be.visible');
          expectNoHorizontalScroll();
          cy.get('.cs-month-grid tbody th[scope="row"]')
            .first()
            .should('have.css', 'position', 'sticky')
            .and('have.css', 'border-left-width', '1px');
        });
      });
    });
  });

  describe('export to Google Drive (US-COMEDOR-20)', () => {
    const drive = report.drive;
    const driveBlock = () => cy.get('[data-testid="dining-drive-export"]');
    const driveButton = () =>
      cy.contains('[data-testid="dining-drive-export"] button', drive.button);

    /** El último sábado anterior a la fecha dada. */
    function previousSaturday(date: string): string {
      let day = addDays(date, -1);
      while (new Date(`${day}T00:00:00Z`).getUTCDay() !== 6) {
        day = addDays(day, -1);
      }
      return day;
    }

    function connectGoogle() {
      cy.visit('/configuracion');
      cy.contains('button', es.googleDrive.connect).click();
      cy.contains('[role="status"]', es.googleDrive.result.connected);
    }

    it('shows the button disabled without a connection, with the link to Settings, and exports once connected, twice in the same sheet', () => {
      const admin = uniqueAdmin();
      registerViaApi(admin);
      seedSchool(admin, ({ calendarId, listed, half }) => {
        cy.visit(`/comedor/calendarios/${calendarId}/informe?vista=dia&fecha=${listed}`);
        cy.contains('button', report.export.button).should('be.visible');
        driveButton().should('be.disabled');
        driveBlock().should('contain', 'Conecta Google Drive en');
        driveBlock().contains('a', 'Configuración').should('have.attr', 'href', '/configuracion');

        connectGoogle();
        cy.visit(`/comedor/calendarios/${calendarId}/informe?vista=dia&fecha=${listed}`);
        driveButton().should('be.enabled').and('have.attr', 'aria-describedby');
        cy.contains(drive.hint).should('be.visible');

        cy.intercept('POST', '/api/dining/calendars/*/report/days/*/google-drive-export').as(
          'exportDay',
        );
        driveButton().click();
        cy.wait('@exportDay').its('response.statusCode').should('equal', 200);
        cy.get('@exportDay')
          .its('response.body.data.export')
          .should('include', { date: listed, rowCount: 2, createdSpreadsheet: true });
        driveBlock()
          .find('[role="status"]')
          .should('contain', 'exportado a Google Drive')
          .find('a')
          .should('have.text', drive.openSheet)
          .and('have.attr', 'target', '_blank')
          .and('have.attr', 'rel', 'noopener noreferrer')
          .invoke('attr', 'href')
          .then((first) => {
            cy.visit(`/comedor/calendarios/${calendarId}/informe?vista=dia&fecha=${half}`);
            driveBlock().find('[role="status"]').should('not.exist');
            driveButton().click();
            cy.wait('@exportDay').its('response.body.data.export').should('include', {
              date: half,
              rowCount: 2,
              createdSpreadsheet: false,
            });
            driveBlock().find('[role="status"] a').should('have.attr', 'href', first);
          });
      });
    });

    it('is not in the month tab and is disabled on a day without dining', () => {
      const admin = uniqueAdmin();
      registerViaApi(admin);
      seedSchool(admin, ({ calendarId, listed, today }) => {
        connectGoogle();
        cy.visit(`/comedor/calendarios/${calendarId}/informe?vista=mes&mes=${listed.slice(0, 7)}`);
        cy.contains('button', report.export.button).should('be.visible');
        cy.get('[data-testid="dining-drive-export"]').should('not.exist');

        cy.visit(
          `/comedor/calendarios/${calendarId}/informe?vista=dia&fecha=${previousSaturday(today)}`,
        );
        driveButton().should('be.disabled');
      });
    });

    it('keeps both buttons at least 44 px high and the page without horizontal scroll at 360 px', () => {
      cy.viewport(360, 740);
      const admin = uniqueAdmin();
      registerViaApi(admin);
      seedSchool(admin, ({ calendarId, listed }) => {
        connectGoogle();
        cy.visit(`/comedor/calendarios/${calendarId}/informe?vista=dia&fecha=${listed}`);
        driveButton().click();
        driveBlock().find('[role="status"]').should('be.visible');

        expectNoHorizontalScroll();
        for (const name of [report.export.button, drive.button]) {
          cy.contains('button', name).invoke('outerHeight').should('be.at.least', 44);
        }
      });
    });
  });

  it('lets a member see the total of today and not open the report', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    seedSchool(admin, ({ calendarId }) => {
      signInAsMember(admin);

      cy.visit('/comedor');
      cy.get('[data-testid="dining-today-attendees"]').should('contain', 'alumno');
      cy.visit(`/comedor/calendarios/${calendarId}/informe`);
      cy.location('pathname').should('equal', '/onboarding');
    });
  });

  it('opens the report of the active calendar from the dining page with its default view', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    seedSchool(admin, ({ calendarId }) => {
      cy.visit('/comedor');
      cy.contains('Recuentos y coste').should('not.exist');
      cy.get('[aria-labelledby="dining-active-title"]')
        .contains('a', 'Informes')
        .should('have.attr', 'href', `/comedor/calendarios/${calendarId}/informe`)
        .click();

      cy.location('pathname').should('equal', `/comedor/calendarios/${calendarId}/informe`);
      cy.location('search').should('equal', '');
      cy.get('[data-testid="dining-report-attendees"]').should('exist');
    });
  });

  it('does not offer the report link to a member on the dining page', () => {
    const admin = uniqueAdmin();
    registerViaApi(admin);
    seedSchool(admin, () => {
      signInAsMember(admin);

      cy.visit('/comedor');
      cy.get('[data-testid="dining-today-attendees"]').should('exist');
      cy.contains('a', report.link).should('not.exist');
    });
  });

  it('keeps both buttons of the active calendar at least 44 px tall at 360 px without horizontal scrolling', () => {
    cy.viewport(360, 740);
    const admin = uniqueAdmin();
    registerViaApi(admin);
    seedSchool(admin, () => {
      cy.visit('/comedor');
      const block = () => cy.get('[aria-labelledby="dining-active-title"]');
      block().contains('a', report.link).should('be.visible');
      block().contains('a', texts.list.view).should('be.visible');
      block()
        .find('a.btn')
        .each(($link) => {
          expect($link[0]?.getBoundingClientRect().height).to.be.at.least(44);
        });
      expectNoHorizontalScroll();
    });
  });

  it('draws the report at 360 px as cards without horizontal scrolling', () => {
    cy.viewport(360, 740);
    const admin = uniqueAdmin();
    registerViaApi(admin);
    seedSchool(admin, ({ calendarId, missing }) => {
      cy.visit(`/comedor/calendarios/${calendarId}/informe?vista=mes&mes=${missing.slice(0, 7)}`);

      cy.get('table').should('not.exist');
      cy.get('main li h3').should('have.length.greaterThan', 0);
      expectNoHorizontalScroll();
    });
  });
});
