## 0. Preparación: crear la rama (MANDATORY - FIRST STEP)

- [x] 0.1 Crear la rama `feature/us-comedor-14-18-retoques-informe` desde `main` actualizada, llevando los cambios sin confirmar (las historias y este cambio), y comprobar que es la rama activa
- [x] 0.2 Comprobar US-COMEDOR-14 a 18 en `docs/User_Stories_MVP.md` según las decisiones aceptadas:
  - la 16 con el color en el nombre y en las «x», y el total sin color;
  - la 17 con las decisiones `[Asumido]` del CSV;
  - la tabla de módulos con «US-COMEDOR-9 a 18».

## 1. Totales por tipo de comida en «Día» (US-COMEDOR-14, TDD)

- [x] 1.1 `DiningReportPage.test.tsx`, tests que fallan:
  - el título es «Totales por tipo de comida» y «Por tipo de comida» no aparece;
  - cada fila lleva el chip y la cifra contiguos, sin `justify-content-between`;
  - en inglés dice «Totals by meal type»;
  - un tipo de 60 caracteres a 360 px.

  Ejecutarlo y ver que falla.
- [x] 1.2 `diningReportExport.test.ts`: la tabla del documento del día se titula «Totales por tipo de comida» («Totals by meal type» en inglés) y el texto antiguo no aparece. Ver que falla.
- [x] 1.3 `i18n/es.json` y `en.json` (`dining.report.mealTypes.title`) y la fila de `DiningReportPage` sin `justify-content-between`. Ver que pasan 1.1 y 1.2.

## 2. Tipo de comida en la línea del nombre (US-COMEDOR-15, TDD)

- [x] 2.1 `DiningClassStudents.test.tsx`, tests que fallan:
  - el nombre y el chip están en el mismo contenedor de una sola línea y el chip va a continuación del nombre;
  - un alumno sin tipo o borrado no lleva chip;
  - las observaciones y «Añadido» siguen fuera de esa línea;
  - `axe` sin violaciones con los 12 colores.

  Ejecutarlo y ver que falla.
- [x] 2.2 `StudentItem` de `DiningClassStudents.tsx`: el nombre y el chip en un `d-flex flex-wrap align-items-center gap-2`. Ver que pasan.

## 3. Cuadrícula con bordes y color solo en nombre y «x» (US-COMEDOR-16, TDD)

- [x] 3.1 `DiningClassMonthAttendance.test.tsx`, tests que fallan:
  - la celda del nombre y las celdas con «x» de un alumno con tipo llevan su fondo y su texto;
  - las celdas de los demás días y la del total no llevan estilo;
  - un alumno sin tipo o borrado no lleva color en ninguna celda;
  - `axe` sin violaciones con los 12 colores.

  Sustituye los tests de «toda la fila con color» de US-COMEDOR-13. Ejecutarlo y ver que falla.
- [x] 3.2 `DiningClassMonthAttendance.tsx`: `colorOf` solo en el `th` del nombre y en las celdas con «x»; el total y los días vacíos sin estilo. Ver que pasan.
- [x] 3.3 `styles/_dining.scss`: borde derecho e inferior de 1 px en todas las celdas, el izquierdo en la columna fija y el superior en la cabecera (`border-collapse: separate`, para que la columna `sticky` conserve sus bordes al desplazarse). La comprobación visual la cubre el E2E (grupo 8), porque jsdom no calcula estilos.

## 4. Exportar a CSV (US-COMEDOR-17, TDD)

- [x] 4.1 `utils/diningClassMonthCsv.test.ts`, tests que fallan:
  - el nombre del fichero (`asistencia-comedor-1o-primaria-a-2026-12.csv`) y el tipo MIME;
  - el BOM, el separador `;` y el final de línea CRLF;
  - la cabecera con una columna por día con su fecha y «Días»;
  - la fila «Estado» con los tres textos completos y vacía en los días con lista;
  - una fila por alumno con su «x», su total y el tipo vacío si no tiene, «Alumno borrado» al final;
  - la fila «Asistentes» con el total igual a `classMonth.attendees`;
  - las celdas con `;`, comillas, comas o saltos de línea entrecomilladas con las comillas duplicadas;
  - un nombre o un tipo que empieza por `=`, `+`, `-` o `@` (también tras un espacio) con apóstrofo, y una fecha o un número sin él;
  - los textos en inglés.

  Ejecutarlo y ver que falla.
- [x] 4.2 `DiningClassMonthAttendance.test.tsx`:
  - el botón «Exportar a CSV» solo aparece con la cuadrícula cargada y con alumnos (no plegada, cargando, con error ni sin asistentes);
  - su nombre accesible lleva la clase y mide al menos 44 px;
  - al pulsarlo llama a `downloadFile` con ese fichero y sin ninguna petición nueva al servicio;
  - `axe` sin violaciones.

  Ver que falla.
- [x] 4.3 `utils/diningClassMonthCsv.ts` (función pura con `slugOf` de `scheduleExport` y `DownloadFile` de `utils/download`), las claves de i18n (`dining.report.classMonth.exportCsv`, `exportCsvNamed` y las cabeceras: tipo de comida, días y estado) en `es.json` y `en.json`, y el botón en `ClassMonthPanel`. Ver que pasan 4.1 y 4.2.

## 5. «Clases» antes que «Días de comedor» en «Mes» (US-COMEDOR-18, TDD)

- [x] 5.1 `DiningReportPage.test.tsx`, tests que fallan:
  - en «Mes» (en tabla y a 360 px) la sección «Clases» va antes que «Días de comedor» en el DOM;
  - «Calendario» conserva su orden;
  - «Día» no cambia;
  - el documento exportado del mes conserva el orden de sus tablas;
  - al cambiar de mes, las clases aparecen plegadas.

  Ejecutarlo y ver que falla.
- [x] 5.2 `ReportBody` de `DiningReportPage.tsx`: extraer `daysSection` y `classesSection` y ordenarlas según la pestaña. Ver que pasan.

## 6. Revisar tests existentes (MANDATORY)

- [x] 6.1 Buscar con `grep` el texto «Por tipo de comida» y «By meal type», y los tests de «toda la fila con color» de la cuadrícula, y actualizar los que dependan de ellos:
  - frontend: `DiningReportPage.test.tsx`, `diningReportExport.test.ts`, `DiningClassMonthAttendance.test.tsx`, `DiningClassStudents.test.tsx`;
  - Cypress: `diningReports.cy.ts`;
  - la spec `dining-reports` (el requisito «Asistentes por tipo de comida de extremo a extremo» también nombra el título) y la historia, solo si quedan referencias.

## 7. Tests y estado de la base de datos (MANDATORY - AGENT MUST EXECUTE)

- [x] 7.1 Capturar el estado de la base de desarrollo (recuentos de las tablas del comedor, alumnos y tipos de comida)
- [x] 7.2 Ejecutar los tests afectados y después, desde la raíz:
  - `npm test`;
  - `npm run lint`;
  - `npm run typecheck --workspaces`;
  - `npm run build`;
  - `npm run api:types:check -w frontend`.
- [x] 7.3 Verificar que la base de desarrollo vuelve a su estado y documentarlo en `reports/<fecha>-step-9-unit-test-and-db-verification-comedor-14-18.md`

## 8. Pruebas manuales con curl (MANDATORY - AGENT MUST EXECUTE)

- [x] 8.1 Este cambio no toca el backend, el contrato ni la base de datos: comprobar con `git diff main --stat -- backend docs/api-spec.yml` que no hay ninguna diferencia.
- [x] 8.2 Con el backend de pruebas en un puerto distinto del 3000 y `BUSINESS_DATE_OVERRIDE`, comprobar con `curl` que las respuestas que usan estas pantallas no cambian (`GET …/report` de un día, `…/days/{date}/students` y `…/months/{month}`): `200`, `no-store` y las mismas claves, y sin datos de alumnos en el log. Parar el backend y comprobar que el puerto queda libre.
- [x] 8.3 Documentar en `reports/<fecha>-step-10-curl-manual-testing-comedor-14-18.md` (sin contraseñas, tokens ni datos personales)

## 9. E2E con Cypress (MANDATORY - AGENT MUST EXECUTE)

- [x] 9.1 Ampliar `cypress/e2e/diningReports.cy.ts`:
  - «Día»: el título «Totales por tipo de comida» con la cifra pegada al chip, y en la lista desplegable de una clase el chip en la misma línea que el nombre (mismo `offsetTop`);
  - «Mes»: «Clases» antes que «Días de comedor»; la cuadrícula con bordes en todas las celdas; el color solo en el nombre y en las «x» de un alumno con tipo; y «Exportar a CSV», con el fichero descargado leído con `cy.readFile` (BOM, `;`, cabecera, «Estado», alumnos con su «x» y «Asistentes»);
  - a 360 px, sin desplazamiento horizontal de la página en ninguna de esas pantallas y con la columna de los alumnos todavía `sticky` y con borde.
- [x] 9.2 Ejecutar en modo headless `diningReports.cy.ts` y después `npm run test:e2e` completo
- [x] 9.3 Verificar la base de datos de test y documentar en `reports/<fecha>-step-11-e2e-cypress-comedor-14-18.md`

## 10. Documentación (MANDATORY)

- [x] 10.1 Actualizar el estado de US-COMEDOR-14 a 18 en `docs/User_Stories_MVP.md` (tabla de módulos) y la línea del comedor de `CLAUDE.md`
- [x] 10.2 Aplicar la skill `update-docs`:
  - `frontend/CLAUDE.md`: el título y la fila de los totales por tipo, el tipo en la línea del nombre, la cuadrícula con bordes y color solo en nombre y «x» (con el detalle de la celda fija) y el CSV (formato y protección frente a fórmulas), y el orden de «Mes»;
  - `backend/CLAUDE.md` y `docs/Modelo_de_Datos/MODELO_DATOS.md`: sin cambios.
- [x] 10.3 Comprobar el modelo de `.claude/settings.json`, ejecutar `graphify update .` y `openspec validate us-comedor-14-18-retoques-informe --strict`

## 11. Despliegue y comprobación en producción

- [ ] 11.1 Abrir la PR con los grupos 0–10 y, tras integrarla la persona usuaria, verificar el despliegue automático y el smoke test
- [ ] 11.2 Comprobar en producción:
  - el `index.html` servido referencia un bundle nuevo, cuyo hash cambia respecto al de US-COMEDOR-13 (`index-C74csTgm.js`), y contiene «Totales por tipo de comida» y «Exportar a CSV»;
  - la persona usuaria, con un navegador real, comprueba los cinco retoques en «Día» y en «Mes».
- [ ] 11.3 Documentar el resultado en `reports/<fecha>-step-13-production-comedor-14-18.md`
