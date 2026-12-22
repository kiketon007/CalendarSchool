## 0. Preparación: crear la rama (MANDATORY - FIRST STEP)

- [x] 0.1 Crear la rama `feature/us-comedor-9-pasar-lista-tipo-comida` desde `main` actualizada y comprobar que es la rama activa
- [x] 0.2 Ajustar US-COMEDOR-9 en `docs/User_Stories_MVP.md` con las decisiones de la exploración:
  - `scholarship` sale de la respuesta ya;
  - `addableStudents` también lleva el tipo;
  - el tipo se muestra aunque el alumno no tenga comedor;
  - la lista del informe queda fuera.

## 1. Contrato

- [x] 1.1 `docs/api-spec.yml`:
  - `DiningAttendanceStudent` sustituye `scholarship` por `mealType` (anulable, `$ref` a `StudentMealType`) en `required` y `properties`;
  - `DiningAddableStudent` añade `mealType` igual;
  - la descripción de `getDiningAttendance` lo documenta (dato sensible; también sin comedor).
- [x] 1.2 Regenerar los tipos del frontend (`npm run api:types -w frontend`), comprobar `api:types:check` y fijar en `api/schema.test.ts` que `DiningAttendanceStudent` y `DiningAddableStudent` llevan `mealType` y no `scholarship`

## 2. Backend: dominio (TDD)

- [x] 2.1 `AttendanceStudent` y `AddableStudent` (`domain/dining/diningAttendance.ts`) cambian `scholarship` por `mealType: StudentMealType | null` (reutilizando el tipo de `domain/student/student.ts`), con el comentario de dato sensible; ajustar `InMemoryDiningRepository` y los dobles de prueba que fabrican paneles

## 3. Backend: aplicación (TDD)

- [x] 3.1 Revisar los tests de los casos de uso de la asistencia (`diningAttendanceUseCases.test.ts`) para la nueva forma del panel y que ningún evento `DINING_ATTENDANCE_*` lleve el tipo

## 4. Backend: infraestructura (TDD)

- [x] 4.1 Test de integración de `PrismaDiningAttendanceRepository.getPanel` (que falla primero):
  - `mealType` con nombre y color en `students` y en `addableStudents`;
  - `null` sin tipo;
  - el tipo de un alumno sin comedor (añadido y que se puede añadir);
  - el color actual tras cambiarlo;
  - sin `scholarship`.
- [x] 4.2 Cambiar las dos lecturas de alumnos de `getPanel`: `mealType: { select: { id, name, color } }` en lugar de `scholarship`, mapeado sin mirar `cafeteria`

## 5. Backend: presentación (TDD)

- [x] 5.1 Actualizar `diningAttendanceRoute.test.ts` (y los fixtures de `diningCalendarsRoute.test.ts` que fabrican alumnos de asistencia) para la nueva forma
- [x] 5.2 Tests de integración HTTP (`diningAttendance.int.test.ts`):
  - el `GET` y el `PUT` devuelven `mealType` y no `scholarship`;
  - el nombre del tipo no aparece en ninguna línea del log de la asistencia.

## 6. Frontend: servicio y datos de prueba (TDD)

- [x] 6.1 Tests y después `services/diningAttendanceService.ts`: validar `mealType` (nulo o `{ id, name, color }` con un color de la paleta, como `studentsService`) en `students` y `addableStudents` y dejar de exigir `scholarship`
- [x] 6.2 Ajustar `testSupport/dining.ts`, `utils/attendanceDiff.test.ts` y los demás fixtures que crean alumnos de asistencia

## 7. Frontend: chip y panel (TDD)

- [x] 7.1 Tests y después `components/MealTypeChip.tsx`:
  - un `span` con `id`, el nombre (`text-break`), el fondo y el texto de `SUBJECT_COLOR_STYLES` y un borde del color;
  - sin `axe` violaciones.
- [x] 7.2 Tests de `DiningAttendancePage` (que fallan primero) y después el cambio:
  - chip junto al nombre con `aria-describedby` desde la casilla;
  - sin chip ni texto vacío si no hay tipo;
  - ninguna marca de beca (fondo, insignia ni texto);
  - el añadido muestra su chip con «Añadido» y «Quitar» antes y después de guardar;
  - lo mismo para `MEMBER` y `ADMIN`;
  - el recuento, «Marcar a todos» y el guardado no cambian;
  - `axe` sin violaciones.
- [x] 7.3 Estilos: borrar `.cs-attendance-row--scholarship` y añadir los del chip (`max-width: 100%`) en `styles/_dining.scss`; quitar las claves i18n de la beca del panel (`dining.attendance.panel.scholarship`) si ya no se usan y, si hace falta, añadir las del chip en `es.json` y `en.json`

## 8. Revisar tests existentes (MANDATORY)

- [x] 8.1 Buscar en backend, frontend y Cypress los usos de `scholarship` ligados a la asistencia (no a la ficha ni a la lista del informe) y actualizarlos; comprobar que la lista del informe (US-COMEDOR-6) sigue igual

## 9. Tests y estado de la base de datos (MANDATORY - AGENT MUST EXECUTE)

- [x] 9.1 Capturar el estado de la base de desarrollo (recuentos de las tablas tocadas)
- [x] 9.2 Ejecutar los tests afectados y después `npm test` desde la raíz, `npm run lint`, `npm run typecheck --workspaces`, `npm run build` y `npm run api:types:check -w frontend`
- [x] 9.3 Verificar que la base de desarrollo vuelve a su estado y documentarlo en `reports/<fecha>-step-9-unit-test-and-db-verification-comedor-9.md`

## 10. Pruebas manuales con curl (MANDATORY - AGENT MUST EXECUTE)

- [x] 10.1 Arrancar el backend local con `BUSINESS_DATE_OVERRIDE` en un día de comedor y preparar un colegio con calendario vigente, una clase, tipos «Sin gluten» y «Vegetariana», un alumno con beca y «Sin gluten», otro sin tipo y uno sin comedor con «Vegetariana»
- [x] 10.2 Comprobar con `curl`:
  - `GET` del panel con `mealType` en `students` y `addableStudents`, sin `scholarship`, y `no-store`;
  - `PUT` que añade al alumno sin comedor y la respuesta lo trae con su tipo;
  - cambiar el color de un tipo y volver a leer;
  - sin token → `401`, clase de otro colegio → `404`;
  - el log no contiene nombres de tipos ni de alumnos.
- [x] 10.3 Borrar los datos, comprobar la línea base, parar el backend y comprobar que el puerto 3000 queda libre
- [x] 10.4 Documentar en `reports/<fecha>-step-10-curl-manual-testing-comedor-9.md` (sin contraseñas, tokens ni datos personales)

## 11. E2E con Cypress (MANDATORY - AGENT MUST EXECUTE)

- [x] 11.1 Ampliar la spec de pasar lista (`cypress/e2e/diningAttendance.cy.ts`):
  - chips «Sin gluten» y «Vegetariana» (este tras añadir al alumno sin comedor);
  - ninguno en el alumno sin tipo;
  - ninguna marca «Beca»;
  - igual para un `MEMBER` (tarea `createUser`) y un `ADMIN`;
  - 360 px con un tipo de 100 caracteres sin desplazamiento horizontal y casillas de 44 px.
- [x] 11.2 Actualizar las specs que comprobaban la beca en el panel (la baja del comedor conserva la beca se comprueba en la ficha, no en el panel)
- [x] 11.3 Ejecutar en modo headless las specs tocadas y después `npm run test:e2e` completo
- [x] 11.4 Verificar y restaurar la base de datos de test y documentar en `reports/<fecha>-step-11-e2e-cypress-comedor-9.md`

## 12. Documentación (MANDATORY)

- [x] 12.1 Actualizar el estado de US-COMEDOR-9 en `docs/User_Stories_MVP.md` (tabla de módulos) y la línea del comedor de `CLAUDE.md`
- [x] 12.2 Aplicar la skill `update-docs`: `backend/CLAUDE.md` (el panel lleva el tipo y no la beca) y `frontend/CLAUDE.md` (el chip y la fila de asistencia)
- [x] 12.3 Comprobar que `.claude/settings.json` sigue en Sonnet con esfuerzo medio, ejecutar `graphify update .` y `openspec validate us-comedor-9-pasar-lista-tipo-comida --strict`

## 13. Despliegue y comprobación en producción

- [x] 13.1 Abrir la PR con los grupos 0–12 y, tras integrarla la persona usuaria, verificar el despliegue automático y el smoke test
- [x] 13.2 Comprobar en producción:
  - `/comedor/asistencia/<id>` sirve la SPA con la CSP;
  - el bundle contiene el cambio;
  - el panel sin token responde `401`;
  - la persona usuaria, con un navegador real, ve los chips en la lista de una clase (recargando una pestaña que estuviera abierta).
- [x] 13.3 Documentar el resultado en `reports/<fecha>-step-13-production-comedor-9.md`
