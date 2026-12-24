import { rmSync } from 'node:fs';
import { defineConfig } from 'cypress';
import {
  backdateClasses,
  createLegacyStudent,
  createUser,
  setUserStatus,
} from '../scripts/e2eData.mjs';

// E2E contra el build servido con `vite preview` (puerto 4173), que hace de proxy de `/api`
// hacia el backend de E2E. El script scripts/e2e.mjs arranca ambos antes de ejecutar Cypress.
export default defineConfig({
  e2e: {
    baseUrl: 'http://localhost:4173',
    specPattern: 'cypress/e2e/**/*.cy.ts',
    supportFile: false,
    video: false,
    setupNodeEvents(on, config) {
      on('task', {
        /** Vacía la carpeta de descargas: Chrome no sobrescribe un fichero que ya existe (le añade « (1)»). */
        deleteDownloads() {
          rmSync(config.downloadsFolder, { recursive: true, force: true });
          return null;
        },
        /**
         * Cambia el estado de un usuario en la base de test, para preparar una cuenta suspendida (la
         * aplicación aún no tiene cómo hacerlo: US02_b). `scripts/e2e.mjs` pasa la URL en
         * `E2E_DATABASE_URL`; `setUserStatus` solo actúa sobre bases cuyo nombre termina en `_test`.
         */
        setUserStatus({
          email,
          status,
        }: {
          email: string;
          status: 'ACTIVE' | 'SUSPENDED' | 'DELETED';
        }) {
          const connectionString = process.env.E2E_DATABASE_URL;
          if (!connectionString) {
            throw new Error('Falta E2E_DATABASE_URL: ejecuta el E2E con `npm run test:e2e`');
          }
          return setUserStatus(connectionString, email, status);
        },
        /**
         * Crea un usuario `ACTIVE` en el colegio del usuario `schoolEmail`, para preparar un miembro
         * (la aplicación aún no tiene cómo hacerlo: las invitaciones llegan con US02_b4). Devuelve el
         * id del usuario creado. Como `setUserStatus`, solo actúa sobre bases `*_test`.
         */
        createUser(user: {
          schoolEmail: string;
          email: string;
          password: string;
          role: 'ADMIN' | 'MEMBER';
          firstName?: string;
          lastName?: string;
        }) {
          const connectionString = process.env.E2E_DATABASE_URL;
          if (!connectionString) {
            throw new Error('Falta E2E_DATABASE_URL: ejecuta el E2E con `npm run test:e2e`');
          }
          return createUser(connectionString, user);
        },
        /**
         * Fija la fecha de creación de las clases del colegio de `schoolEmail`, para preparar un curso
         * «antiguo» (el informe del comedor solo espera una clase desde el día de su creación). Como
         * `setUserStatus`, solo actúa sobre bases `*_test`. Devuelve cuántas clases cambió.
         */
        backdateClasses({ schoolEmail, createdAt }: { schoolEmail: string; createdAt: string }) {
          const connectionString = process.env.E2E_DATABASE_URL;
          if (!connectionString) {
            throw new Error('Falta E2E_DATABASE_URL: ejecuta el E2E con `npm run test:e2e`');
          }
          return backdateClasses(connectionString, schoolEmail, createdAt);
        },
        /**
         * Crea un alumno con comedor y sin tipo de comida en el colegio de `schoolEmail`, para preparar un alumno
         * anterior a US-CONFIG-MEALS_f (la aplicación ya no deja crearlo). Como `setUserStatus`, solo actúa sobre
         * bases `*_test`. Devuelve el id del alumno.
         */
        createLegacyStudent(student: {
          schoolEmail: string;
          courseId: string;
          classId?: string | null;
          firstName: string;
          lastName: string;
          scholarship?: boolean;
          observations?: string | null;
        }) {
          const connectionString = process.env.E2E_DATABASE_URL;
          if (!connectionString) {
            throw new Error('Falta E2E_DATABASE_URL: ejecuta el E2E con `npm run test:e2e`');
          }
          return createLegacyStudent(connectionString, student);
        },
      });
    },
    // Por defecto Cypress elimina la CSP entera. Con `true` quitaría además default-src,
    // script-src, frame-src y form-action, justo las que protegen contra scripts ajenos; el array
    // las conserva. `frame-ancestors` lo elimina siempre y solo se comprueba con la cabecera.
    experimentalCspAllowList: [
      'default-src',
      'child-src',
      'frame-src',
      'script-src',
      'script-src-elem',
      'form-action',
    ],
  },
});
