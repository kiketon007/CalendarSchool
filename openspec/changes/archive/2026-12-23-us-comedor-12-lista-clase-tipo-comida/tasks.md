## 0. Preparación: crear la rama (MANDATORY - FIRST STEP)

- [x] 0.1 Crear la rama `feature/us-comedor-12-lista-clase-tipo-comida` desde `main` actualizada, llevando los cambios sin confirmar (la historia y este cambio), y comprobar que es la rama activa
- [x] 0.2 Comprobar el ajuste de US-COMEDOR-12 en `docs/User_Stories_MVP.md` según las decisiones de la exploración:
  - criterio 4 sin `[Asumido]` y con «Marcas» solo con «Añadido»;
  - criterio 5 dice «lista de alumnos» en lugar de «tabla»;
  - en los requisitos no funcionales, `mealType` sustituye a `foodType`, sin beca, y el chip HTML es compartido.

## 1. Contrato

- [x] 1.1 `docs/api-spec.yml`, en `DiningClassListStudent`:
  - `foodType` pasa a `mealType` (`StudentMealType` o `null`, requerido);
  - se quita `scholarship` de `properties` y de `required`;
  - se actualizan las descripciones (el alumno borrado lleva cuatro campos nulos).
- [x] 1.2 Regenerar los tipos del frontend (`npm run api:types -w frontend`) y comprobar `api:types:check`

## 2. Backend: dominio (TDD)

- [x] 2.1 `diningClassList.test.ts`: casos que fallan:
  - un alumno con ficha conserva su `mealType` `{ id, name, color }` o `null`;
  - un alumno borrado lleva `mealType: null`;
  - ningún alumno tiene `scholarship` ni `foodType`;
  - el orden no cambia.

  Ejecutarlo y ver que falla.
- [x] 2.2 `diningClassList.ts`: `ClassListStudentRecord` y `DiningClassListStudent` con `mealType: StudentMealType | null` (de `domain/student/student.ts`) y sin `scholarship`. Ver que pasan.

## 3. Backend: aplicación (TDD)

- [x] 3.1 `getDiningClassList.test.ts`: ajustar los dobles a la forma nueva (el caso de uso devuelve `mealType` y no `scholarship`). Ver que falla con los dobles antiguos y que pasa sin tocar el caso de uso, o ajustarlo si hace falta.

## 4. Backend: infraestructura (TDD)

- [x] 4.1 `prismaDiningClassListRepository.int.test.ts`: casos que fallan:
  - un alumno con tipo lleva `mealType` con su `id`, `name` y `color`;
  - uno sin tipo lleva `null`;
  - un añadido sin comedor conserva su tipo;
  - un borrado lleva `record: null`;
  - ningún registro lleva `scholarship`.

  Ejecutarlo y ver que falla.
- [x] 4.2 `PrismaDiningClassListRepository`: `select` de `mealType { id, name, color }`, sin `scholarship`, y mapeo a `StudentMealType`. Ver que pasan.

## 5. Backend: HTTP e integración (TDD)

- [x] 5.1 `diningCalendarsRoute.test.ts`: el `200` de los alumnos de una clase serializa `mealType` y no lleva `scholarship` ni `foodType`. Ver que falla y que pasa sin tocar el router, o ajustarlo.
- [x] 5.2 `diningReports.int.test.ts`:
  - flujo HTTP: un alumno con tipo y color, uno sin tipo, un añadido sin comedor con tipo y un borrado; ninguno con `scholarship`;
  - el log de la petición no contiene el nombre del tipo ni los de los alumnos.

## 6. Frontend: tests que fallan (TDD)

- [x] 6.1 `diningReportsService.test.ts` y los dobles (`testSupport/dining.ts`):
  - `getClassList` acepta `mealType` válido o `null`;
  - rechaza (`unavailable`) un `mealType` con un color fuera de la paleta o sin `mealType`;
  - ya no exige `foodType` ni `scholarship`.

  Ajustar las fixtures para que compilen.
- [x] 6.2 `DiningReportPage.test.tsx` o el test de `DiningClassStudents`, en la clase desplegada:
  - el chip del tipo con su color;
  - nada sin tipo;
  - ninguna «Beca»;
  - «Añadido» y «Alumno borrado» como hoy;
  - textos en inglés;
  - `axe` sin violaciones con los 12 colores.

  Ejecutarlo y ver que falla.
- [x] 6.3 Test del helper del chip HTML (`mealTypeChipHtml.test.ts`): el `<span class="meal-type">` con el fondo, el texto y el borde de `SUBJECT_COLOR_STYLES` y el nombre escapado. Ver que falla.
- [x] 6.4 `diningClassListExport.test.ts`:
  - la celda del tipo lleva el chip con su color y el nombre escapado, o queda vacía;
  - «Marcas» solo lleva «Añadido»;
  - el documento no contiene «Beca»;
  - lleva la regla `.meal-type` y `print-color-adjust: exact`.

  Ejecutarlo y ver que falla.

## 7. Frontend: implementación

- [x] 7.1 `utils/mealTypeChipHtml.ts`: el helper. `utils/diningReportExport.ts` lo usa en lugar de su código en línea; ver que siguen pasando los tests de US-COMEDOR-11.
- [x] 7.2 `services/diningReportsService.ts`: `DiningClassListStudent` con `mealType` y la guarda con `isStudentMealType`. Ver que pasan los tests de 6.1.
- [x] 7.3 `components/DiningClassStudents.tsx` (`StudentItem`): `MealTypeChip` en lugar del texto y sin la insignia «Beca». Ver que pasan los tests de 6.2.
- [x] 7.4 `utils/diningClassListExport.ts`: el chip en la celda del tipo y sin beca en «Marcas». Ver que pasan los tests de 6.4.
- [x] 7.5 `i18n/es.json` y `en.json`: quitar `dining.report.classList.scholarship`, tras comprobar con `grep` que no queda ningún uso.

## 8. Revisar tests existentes (MANDATORY)

- [x] 8.1 Revisar los tests que construyen alumnos de la lista de una clase y actualizar los que dependan de `foodType` o `scholarship`:
  - backend: `diningClassList`, `getDiningClassList`, el repositorio, la ruta y la integración;
  - frontend: el servicio, `DiningReportPage`, la exportación y `testSupport`;
  - Cypress: `diningReports.cy.ts`.

## 9. Tests y estado de la base de datos (MANDATORY - AGENT MUST EXECUTE)

- [x] 9.1 Capturar el estado de la base de desarrollo (recuentos de las tablas del comedor, alumnos y tipos de comida)
- [x] 9.2 Ejecutar los tests afectados y después, desde la raíz:
  - `npm test`;
  - `npm run lint`;
  - `npm run typecheck --workspaces`;
  - `npm run build`;
  - `npm run api:types:check -w frontend`.
- [x] 9.3 Verificar que la base de desarrollo vuelve a su estado y documentarlo en `reports/<fecha>-step-9-unit-test-and-db-verification-comedor-12.md`

## 10. Pruebas manuales con curl (MANDATORY - AGENT MUST EXECUTE)

- [x] 10.1 Arrancar el backend local con el captcha falso y la base de test, en un puerto distinto del 3000 si está ocupado por el servidor de desarrollo de la persona usuaria. Preparar un colegio con un calendario, un tipo de comida y alumnos con tipo y beca, sin tipo y añadidos, que pasan lista un día.
- [x] 10.2 Comprobar con `curl`:
  - `GET /api/dining/calendars/{id}/report/classes/{classId}/days/{date}/students` como `ADMIN` → `200`, con `mealType` `{ id, name, color }` o `null`, sin `scholarship` ni `foodType` y en el orden de siempre;
  - sin token → `401`;
  - como `MEMBER` → `403`;
  - clase sin lista → `404`;
  - en el log, ningún nombre de tipo ni de alumno.
- [x] 10.3 Parar el backend y comprobar que el puerto usado queda libre
- [x] 10.4 Documentar en `reports/<fecha>-step-10-curl-manual-testing-comedor-12.md` (sin contraseñas, tokens ni datos personales)

## 11. E2E con Cypress (MANDATORY - AGENT MUST EXECUTE)

- [x] 11.1 Ampliar `cypress/e2e/diningReports.cy.ts`:
  - una clase con lista con un alumno con tipo y beca, otro sin tipo y otro añadido;
  - al desplegarla, el chip con el color de su tipo, sin «Beca» y con «Añadido»;
  - el HTML exportado lleva el chip con su color y no lleva «Beca»;
  - a 360 px no hay desplazamiento horizontal (`axe` con los 12 colores ya lo cubren los tests de componente de 6.2).
- [x] 11.2 Ejecutar en modo headless `diningReports.cy.ts` y después `npm run test:e2e` completo
- [x] 11.3 Verificar la base de datos de test y documentar en `reports/<fecha>-step-11-e2e-cypress-comedor-12.md`

## 12. Documentación (MANDATORY)

- [x] 12.1 Actualizar el estado de US-COMEDOR-12 en `docs/User_Stories_MVP.md` (tabla de módulos) y la línea del comedor de `CLAUDE.md`
- [x] 12.2 Aplicar la skill `update-docs`:
  - `backend/CLAUDE.md`: la lista de una clase devuelve `mealType` y no la beca;
  - `frontend/CLAUDE.md`: el chip en la lista desplegada y en su documento, y el helper compartido;
  - `docs/Modelo_de_Datos/MODELO_DATOS.md` solo si procede (no hay cambios de tablas).
- [x] 12.3 Comprobar el modelo de `.claude/settings.json`, ejecutar `graphify update .` y `openspec validate us-comedor-12-lista-clase-tipo-comida --strict`

## 13. Despliegue y comprobación en producción

- [x] 13.1 Abrir la PR con los grupos 0–12 y, tras integrarla la persona usuaria, verificar el despliegue automático y el smoke test
- [x] 13.2 Comprobar en producción:
  - el `index.html` servido referencia un bundle nuevo (su hash cambia respecto al de US-COMEDOR-11, `index-BwH3qSIy.js`); «Beca» sigue en el bundle por la ficha del alumno, así que no sirve para comprobarlo;
  - la persona usuaria, con un navegador real, ve en «Día» del informe la lista desplegada de una clase con el chip de color de cada tipo y sin «Beca».
- [x] 13.3 Documentar el resultado en `reports/<fecha>-step-13-production-comedor-12.md`
