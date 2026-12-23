## 0. Preparación: crear la rama (MANDATORY - FIRST STEP)

- [x] 0.1 Crear la rama `feature/us-comedor-13-cuadricula-mes` desde `main` actualizada, llevando los cambios sin confirmar (la historia y este cambio), y comprobar que es la rama activa
- [x] 0.2 Comprobar el ajuste de US-COMEDOR-13 en `docs/User_Stories_MVP.md` según las decisiones de la exploración:
  - ningún `[Asumido]`;
  - el botón «Asistencia» en las filas y en las tarjetas, y nada en «Calendario»;
  - en los criterios 2 y 7, las marcas «p», «—» y «s/l» con su leyenda;
  - en el criterio 8, el total que coincide con la tabla «Clases»;
  - en el requisito no funcional, la ruta, `AAAA-MM` y los cuatro estados.

## 1. Contrato

- [x] 1.1 `docs/api-spec.yml`:
  - la ruta `/api/dining/calendars/{id}/report/classes/{classId}/months/{month}` (`getDiningClassMonth`, Bearer, `no-store`, respuestas `200`, `400`, `401`, `403`, `404`, `500` y `503` con `components.responses`) y su descripción;
  - el parámetro `DiningReportMonth`;
  - los esquemas `DiningClassMonthResponse`, `DiningClassMonth`, `DiningClassMonthDay`, `DiningClassMonthDayStatus` y `DiningClassMonthStudent`, con un ejemplo con un alumno borrado.
- [x] 1.2 Regenerar los tipos del frontend (`npm run api:types -w frontend`) y comprobar `api:types:check`

## 2. Backend: dominio (TDD)

- [x] 2.1 Extraer de `buildDiningReport` el helper `diningDaysBetween(calendar, from, to)` (laborables no cerrados dentro del periodo) y comprobar que los tests de `diningReport.test.ts` siguen pasando sin cambios
- [x] 2.2 Generalizar `sortClassListStudents` (`diningClassList.ts`) sobre `{ studentId, deleted, lastName, firstName }` y comprobar que `diningClassList.test.ts` sigue pasando
- [x] 2.3 `diningClassMonth.test.ts`: casos que fallan para `buildDiningClassMonth`:
  - un día por día de comedor del rango, sin fines de semana ni días sin comedor, recortado al periodo;
  - estados `LISTED` (también hoy y con 0 asistentes), `NO_LIST`, `PENDING` y `NOT_EXPECTED`, tanto antes de la creación como con una clase que ya no existe;
  - los nombres de la última lista o, sin listas, los actuales;
  - las fechas de cada alumno ordenadas, su ficha con `mealType` o `deleted: true` con tres campos nulos;
  - el orden por apellidos y nombre con los borrados al final;
  - `attendees` por día y total, con la suma de las fechas igual al total.

  Ejecutarlo y ver que falla.
- [x] 2.4 `diningClassMonth.ts`: tipos, `buildDiningClassMonth` y el puerto `DiningClassMonthRepository`. Ver que pasan.

## 3. Backend: aplicación (TDD)

- [x] 3.1 `getDiningClassMonth.test.ts`: casos que fallan, con dobles del repositorio y del calendario y un `Clock` fijo:
  - `month` inválido → `INVALID_FORMAT`, antes de leer el calendario;
  - calendario ajeno → `DiningCalendarNotFound`;
  - mes sin días en el periodo → `OUT_OF_RANGE` en `month`;
  - mes recortado al periodo (`from` y `to`);
  - clase sin ficha ni listas → `DiningClassNotFound`;
  - clase borrada con listas → resultado.

  Ejecutarlo y ver que falla.
- [x] 3.2 `getDiningClassMonth.ts` (`GetDiningClassMonth`). Ver que pasan.

## 4. Backend: infraestructura (TDD)

- [x] 4.1 `prismaDiningClassMonthRepository.int.test.ts`: casos que fallan:
  - la clase actual con el día de su creación en Madrid, o `null` si es de otro colegio o no existe;
  - solo las listas de la clase en el rango y en ese calendario (no las de otro calendario, otra clase u otro colegio), con sus asistencias `attended`, añadidos incluidos;
  - las fichas con `mealType` `{ id, name, color }` o `null`;
  - un alumno borrado o de otro colegio sin ficha;
  - menos de 1 s con 30 alumnos y 23 días.

  Ejecutarlo y ver que falla.
- [x] 4.2 `PrismaDiningClassMonthRepository`: tres lecturas (clase y listas en paralelo, fichas después) con `translateDatabaseErrors`. Ver que pasan.

## 5. Backend: HTTP e integración (TDD)

- [x] 5.1 `diningCalendarsRoute.test.ts`, la ruta nueva:
  - `200` con `data.classMonth`;
  - `401` sin token;
  - `403` a un `MEMBER` con parámetros inválidos;
  - `404` con `id` o `classId` que no son UUID, sin llegar al caso de uso;
  - `400` con `month` inválido;
  - `no-store`;
  - ningún nombre de alumno ni de tipo en el log.

  Ver que falla.
- [x] 5.2 Ruta en `diningCalendarsRouter.ts` y cableado en `composeApp.ts`, `app.ts` y los dobles (`test/support/appDoubles.ts`). Ver que pasan.
- [x] 5.3 `diningReports.int.test.ts`, flujo HTTP real:
  - una clase con alumnos con tipo y sin él, un añadido sin comedor, un borrado y un día pasado sin lista;
  - el total y los días `NO_LIST` de la clase coinciden con el informe del mismo mes;
  - una clase borrada con listas responde `200`;
  - otra clase o colegio responde `404`;
  - el log no contiene nombres ni tipos.

## 6. Frontend: tests que fallan (TDD)

- [x] 6.1 `diningReportsService.test.ts` y los dobles de `testSupport/dining.ts`:
  - `getClassMonth` pide la ruta con `AAAA-MM` y devuelve `classMonth`;
  - rechaza (`unavailable`) un estado desconocido, un `mealType` con un color fuera de la paleta y la falta de `attendedDates`;
  - `401`, `403` y `404` como en `getClassList`.

  Añadir las fixtures del mes.
- [x] 6.2 `DiningClassMonthAttendance.test.tsx`:
  - el botón con `aria-expanded`, `aria-controls` y «Ver la asistencia de {curso} {clase}»;
  - «Cargando…» con `role="status"`, el error con «Reintentar» que vuelve a pedir, y sin petición repetida al plegar y desplegar;
  - la tabla con `caption`, cabeceras de día con la inicial y las marcas «s/l», «p» y «—» con su texto oculto, y la leyenda;
  - las filas en orden, con la «x» y «Asistió», el tipo como texto, el color en todas las celdas de una fila con tipo, sin color sin tipo y en «Alumno borrado»;
  - la columna «Días», la fila «Asistentes» y el total;
  - el mensaje sin asistentes;
  - los textos en inglés;
  - `axe` sin violaciones con los 12 colores.

  Ejecutarlo y ver que falla.
- [x] 6.3 `DiningReportPage.test.tsx`:
  - en «Mes», cada clase (fila y tarjeta) tiene «Asistencia» y despliega su cuadrícula;
  - al cambiar de mes todas aparecen plegadas;
  - en «Calendario» no hay botones «Asistencia»;
  - el HTML exportado del mes no lleva cuadrículas.

  Ver que falla.

## 7. Frontend: implementación

- [x] 7.1 `services/diningReportsService.ts`: tipos, `isClassMonth` y `getClassMonth`. Ver que pasan los tests de 6.1.
- [x] 7.2 `components/DiningClassMonthAttendance.tsx`: el hook `useClassMonthToggle`, el botón y el panel con la tabla, y los estilos de la columna fija y las columnas estrechas en el CSS del proyecto. Ver que pasan los tests de 6.2.
- [x] 7.3 `pages/DiningReportPage.tsx`: la tabla y las tarjetas de «Clases» con el botón y la fila de la cuadrícula solo en «Mes», con `key` por clase y mes. Ver que pasan los tests de 6.3.
- [x] 7.4 `i18n/es.json` y `en.json`: claves nuevas bajo `dining.report.classMonth` (botón, título, marcas, leyenda, «Asistió», «Días», «Asistentes», «Alumno borrado» si no se reutiliza, sin asistentes, carga y error), con las mismas claves en los dos idiomas

## 8. Revisar tests existentes (MANDATORY)

- [x] 8.1 Revisar los tests que dependen de lo que se toca y actualizar los que hagan falta:
  - backend: `diningReport`, `diningClassList`, `getDiningClassList`, la ruta, `appDoubles` y la integración;
  - frontend: el servicio, `DiningReportPage`, `DiningClassStudents`, la exportación y `testSupport`;
  - Cypress: `diningReports.cy.ts`.

## 9. Tests y estado de la base de datos (MANDATORY - AGENT MUST EXECUTE)

- [x] 9.1 Capturar el estado de la base de desarrollo (recuentos de las tablas del comedor, alumnos, clases y tipos de comida)
- [x] 9.2 Ejecutar los tests afectados y después, desde la raíz:
  - `npm test`;
  - `npm run lint`;
  - `npm run typecheck --workspaces`;
  - `npm run build`;
  - `npm run api:types:check -w frontend`.
- [x] 9.3 Verificar que la base de desarrollo vuelve a su estado y documentarlo en `reports/<fecha>-step-9-unit-test-and-db-verification-comedor-13.md`

## 10. Pruebas manuales con curl (MANDATORY - AGENT MUST EXECUTE)

- [x] 10.1 Arrancar el backend local con el captcha falso, la base de test y `BUSINESS_DATE_OVERRIDE`, en un puerto distinto del 3000 si lo ocupa el servidor de desarrollo de la persona usuaria. Preparar un colegio con:
  - un calendario y un tipo de comida;
  - una clase con alumnos con tipo y sin él;
  - listas de varios días del mes, con un alumno añadido y un día pasado sin lista.
- [x] 10.2 Comprobar con `curl`:
  - `GET /api/dining/calendars/{id}/report/classes/{classId}/months/{AAAA-MM}` como `ADMIN` → `200`, con los días y sus estados, los alumnos en orden con sus fechas y `mealType`, y el total igual al de la clase en el informe del mes;
  - `month` inválido y fuera del periodo → `400`;
  - sin token → `401`;
  - como `MEMBER` → `403`;
  - clase de otro colegio o inexistente → `404`;
  - `Cache-Control: no-store`;
  - en el log, ningún nombre de tipo ni de alumno.
- [x] 10.3 Parar el backend y comprobar que el puerto usado queda libre
- [x] 10.4 Documentar en `reports/<fecha>-step-10-curl-manual-testing-comedor-13.md` (sin contraseñas, tokens ni datos personales)

## 11. E2E con Cypress (MANDATORY - AGENT MUST EXECUTE)

- [x] 11.1 Ampliar `cypress/e2e/diningReports.cy.ts`:
  - una clase con Marta (con «Vegetariana») y Pablo (sin tipo) que pasan lista algún día del mes;
  - en «Mes», desplegar la clase: las «x», la fila de Marta con el color del tipo, la de Pablo sin color y los totales iguales a la tabla «Clases»;
  - a 360 px, sin desplazamiento horizontal de la página.
- [x] 11.2 Ejecutar en modo headless `diningReports.cy.ts` y después `npm run test:e2e` completo
- [x] 11.3 Verificar la base de datos de test y documentar en `reports/<fecha>-step-11-e2e-cypress-comedor-13.md`

## 12. Documentación (MANDATORY)

- [x] 12.1 Actualizar el estado de US-COMEDOR-13 en `docs/User_Stories_MVP.md` (tabla de módulos) y la línea del comedor de `CLAUDE.md`
- [x] 12.2 Aplicar la skill `update-docs`:
  - `backend/CLAUDE.md`: el endpoint de la asistencia de una clase en un mes, sus tres lecturas y el helper de días compartido;
  - `frontend/CLAUDE.md`: la cuadrícula en «Mes», el hook compartido entre fila y tarjeta, y la columna fija;
  - `docs/Modelo_de_Datos/MODELO_DATOS.md` solo si procede (no hay cambios de tablas).
- [x] 12.3 Comprobar el modelo de `.claude/settings.json`, ejecutar `graphify update .` y `openspec validate us-comedor-13-cuadricula-mes --strict`

## 13. Despliegue y comprobación en producción

- [ ] 13.1 Abrir la PR con los grupos 0–12 y, tras integrarla la persona usuaria, verificar el despliegue automático y el smoke test
- [ ] 13.2 Comprobar en producción:
  - el `index.html` servido referencia un bundle nuevo, cuyo hash cambia respecto al de US-COMEDOR-12;
  - la ruta nueva sin token responde `401`, no `404`;
  - la persona usuaria, con un navegador real, despliega una clase en «Mes» y ve la cuadrícula con el color de cada tipo.
- [ ] 13.3 Documentar el resultado en `reports/<fecha>-step-13-production-comedor-13.md`
