# Paso 11: E2E con Cypress (us-config-meals-catalog-student)

Fecha: 2026-12-22. Rama: `feature/us-config-meals-catalog-student`.

## Specs tocadas

- `frontend/cypress/e2e/students.cy.ts` (de 35 a 44 tests): un bloque nuevo, «the meal type of a student», con 8 tests, y los existentes adaptados a `#student-mealTypeId`:
  - un `ADMIN` elige un tipo del catálogo al crear, lo cambia, lo quita y lo recupera (el `POST` y el `PUT` llevan `mealTypeId` y el `PUT` sin tipo lleva `null`);
  - con comedor «No» y de vuelta a «Sí» reaparece el tipo guardado;
  - con el catálogo vacío, el desplegable solo ofrece «Sin tipo de comida» y «Configuración» es un enlace a `/configuracion`;
  - un `MEMBER` (tarea `createUser`) ve el mismo desplegable con los mismos tipos, y con el catálogo vacío la ayuda sin enlace;
  - con `GET /api/meal-types` simulado como `503`, la edición muestra el aviso, el desplegable deshabilitado con el tipo del alumno, guarda sin cambiarlo y, tras «Reintentar», lo habilita;
  - la API responde `400 NOT_FOUND` a un tipo que no existe e ignora el `foodType` de texto;
  - un tipo de 100 caracteres sin espacios no desborda a 360 ni a 1280 px.
- `settings.cy.ts`: el `MEMBER` que llama a la API lee los tipos (`200`) y recibe `403` en `POST` y en `PATCH`.
- `diningReports.cy.ts`: la lista de alumnos de una clase muestra el nombre del tipo del catálogo del alumno.

## Resultado

- Las tres specs en modo headless: 44 + 10 + 16 pasan.
- `npm run test:e2e` completo: **452 de 452 tests pasan** (11 min 43 s), sin fallos.
- Puertos 3001 y 4173 libres al terminar.
- Un primer intento falló por una aserción propia de 44 px de alto sobre el desplegable: no la pide ninguna spec (los demás desplegables del formulario miden lo mismo, 38 px) y se retiró.

## Base de datos de test

El E2E vacía las tablas al empezar y nunca al terminar, así que el esquema `public` de `calendarschool_test` conserva los datos de esta ejecución. La migración `student_meal_type` se aplicó a ese esquema al arrancar (`_prisma_migrations` 28). `calendarschool` (desarrollo) coincide con la línea base del paso 9.
