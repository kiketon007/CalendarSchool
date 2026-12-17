## 0. Preparación: crear la rama (MANDATORY - FIRST STEP)

- [x] 0.1 Crear desde `main` la rama `feature/us-comedor-clase-por-defecto` con los artefactos de este cambio y la corrección de US-COMEDOR-8 en `docs/User_Stories_MVP.md` (sin `.claude/settings.json.graphify-bak`)
- [x] 0.2 Verificar la rama actual, que el árbol de trabajo solo contiene esos ficheros y `.claude/settings.json`, y que este vuelve a Sonnet con esfuerzo medio al empezar la implementación

## 1. Contrato (primero)

- [x] 1.1 Añadir a `docs/api-spec.yml`:
  - la operación `PUT /api/users/{id}/default-class` (`setUserDefaultClass`, tag de usuarios, `bearerAuth`, solo `ADMIN`) con `SetUserDefaultClassRequest` (`classId`: `uuid` o `null`), respuesta `200` con `SchoolUserResponse` y `NoStore`, y las respuestas comunes `400`, `401`, `403`, `404` y `503`;
  - `SchoolUser.defaultClass` (requerido, `SchoolUserDefaultClass` `{ id, name, courseName }` o `null`) con su ejemplo;
  - `SessionUser.defaultClassId` (requerido, `uuid` o `null`).
- [x] 1.2 Regenerar `frontend/src/api/generated/schema.ts` con `npm run api:types -w frontend` y comprobar `npm run api:types:check -w frontend`

## 2. Backend: modelo de datos

- [x] 2.1 Añadir a `prisma/schema.prisma` `User.defaultClassId` (`default_class_id`, `uuid`, opcional) con la relación `UserDefaultClass` hacia `SchoolClass` (`onDelete: SetNull`), `SchoolClass.defaultForUsers` y `@@index([defaultClassId])`
- [x] 2.2 Generar la migración `user_default_class` con `prisma migrate dev --create-only`, revisar que solo añade la columna, la clave ajena `ON DELETE SET NULL` y el índice (sin tocar los `CHECK` escritos a mano), y aplicarla a la base de desarrollo
- [x] 2.3 Escribir los tests de integración del esquema (`usersSchema.int.test.ts` o el existente de usuarios):
  - borrar una clase deja a nulo la columna de los usuarios que la tenían;
  - borrar el curso hace lo mismo por la cascada;
  - el usuario sigue existiendo;
  - un `default_class_id` inexistente se rechaza por la clave ajena.

## 3. Backend: dominio y aplicación (TDD)

- [x] 3.1 Escribir los tests que fallan de `parseSetDefaultClassRequest`:
  - `{ classId: <uuid> }` y `{ classId: null }` son válidos;
  - sin `classId` → `REQUIRED`;
  - un texto que no es UUID, un número o un objeto → `INVALID_FORMAT`;
  - ignora las propiedades desconocidas;
  - un cuerpo que no es un objeto → `REQUIRED`.
- [x] 3.2 Implementar `application/users/setDefaultClassRequest.ts` hasta que pasen
- [x] 3.3 Añadir `defaultClass: { id, name, courseName } | null` a `SchoolUser` (`domain/user/schoolUser.ts`), el método `setDefaultClass` al puerto `SchoolUserRepository` (resultado `notFound`, `classNotFound` o `{ user, previousClassId }`) y el error de dominio `DefaultClassNotFound`
- [x] 3.4 Escribir los tests que fallan de `SetUserDefaultClass` con un doble del repositorio:
  - asignar → devuelve el usuario y registra `USER_DEFAULT_CLASS_CHANGED` con `previous_class_id` y `class_id`;
  - la misma clase → sin evento;
  - quitar → evento con `class_id: null`;
  - `notFound` → `UserNotFound` sin evento;
  - `classNotFound` → `ValidationError` con `NOT_FOUND` en `classId` y `USER_DEFAULT_CLASS_CHANGE_REJECTED` (`CLASS_NOT_FOUND`);
  - ningún evento lleva nombres ni emails.
- [x] 3.5 Implementar `application/users/setUserDefaultClass.ts` hasta que pasen
- [x] 3.6 Escribir el test que falla de `RefreshSession`: devuelve `defaultClassId` del usuario (con clase y sin ella). Implementar el campo en su resultado y en la lectura del usuario hasta que pase.

## 4. Backend: infraestructura (TDD, integración)

- [x] 4.1 Escribir los tests de integración que fallan de `PrismaSchoolUserRepository`:
  - `listBySchool` devuelve `defaultClass` con el nombre actual de la clase y de su curso, sin consultas por usuario;
  - `setDefaultClass` asigna, quita y no escribe si no cambia (`updated_at` igual);
  - una clase de otro colegio o inexistente → `classNotFound` sin cambios;
  - un usuario de otro colegio o `DELETED` → `notFound`, que gana a la clase inexistente;
  - un usuario `SUSPENDED` se acepta;
  - carrera de asignación y borrado del curso de la clase en varias rondas → nunca un error inesperado, y al final la columna es nula o la respuesta fue `classNotFound`;
  - las respuestas de rol, baja y reactivación conservan `defaultClass`.
- [x] 4.2 Implementar `setDefaultClass` en `infrastructure/prisma/prismaSchoolUserRepository.ts` (clase `FOR SHARE` filtrada por colegio, después usuario `FOR UPDATE`, escritura si cambia y relectura en la misma transacción, dentro de `translateDatabaseErrors`) y la clase en las lecturas de `SchoolUser`, hasta que pasen
- [x] 4.3 Añadir `defaultClassId` a la lectura del usuario que usa `RefreshSession` (repositorio de sesión o de credenciales), con su test de integración

## 5. Backend: presentación y composición (TDD)

- [x] 5.1 Escribir los tests que fallan de la ruta en el test de `usersRouter`:
  - `200` con `defaultClass` y `Cache-Control: no-store`;
  - `401` sin token;
  - `403` a un `MEMBER` aunque el `id` y el cuerpo no sean válidos;
  - `404` con `id` que no es UUID y con `UserNotFound`;
  - `400` con `REQUIRED`, `INVALID_FORMAT` y `NOT_FOUND` en `classId`.
- [x] 5.2 Añadir `PUT /:id/default-class` a `usersRouter`, traducir `DefaultClassNotFound`, si hace falta, solo en `errorHandler.ts`, y componer `SetUserDefaultClass` en `composeApp.ts` y `app.ts` (y en `test/support/appDoubles.ts`), hasta que pasen
- [x] 5.3 Ampliar el test de integración HTTP de usuarios (sesión real):
  - asignar, verla en `GET /api/users` y en `POST /api/auth/refresh`;
  - quitarla;
  - `403` a un `MEMBER`;
  - `404` con un usuario de otro colegio;
  - borrar la clase la deja a `null` en el listado y en el refresh;
  - el log no contiene nombres ni emails.

## 6. Frontend: sesión, servicio y comedor (TDD)

- [x] 6.1 Actualizar el tipo del usuario de la sesión (`SessionProvider`/`sessionService`) con `defaultClassId` desde los tipos generados y los dobles de sesión de los tests (`testSupport`)
- [x] 6.2 Escribir los tests que fallan de `usersService.setDefaultClass(fetch, userId, classId)`:
  - la URL, el método y el cuerpo;
  - `200` → el usuario;
  - `400` con `NOT_FOUND` en `classId` → `classNotFound`;
  - `404`, `403`, `401`, `503`, la red y una respuesta inesperada, como el resto del servicio, sin lanzar.
- [x] 6.3 Implementar `setDefaultClass` en `services/usersService.ts` hasta que pasen
- [x] 6.4 Escribir los tests que fallan de `initialClassId(courses, defaultClassId)` (`utils/`):
  - la clase está → su `id`;
  - no está → `''`;
  - `null` → `''`.
  
  Implementarla.
- [x] 6.5 Escribir los tests que fallan de `DiningAttendanceSection`:
  - con `defaultClassId` de una clase cargada, «Clase» la tiene elegida y no navega;
  - «Pasar lista» lleva a su panel;
  - sin clase, o con una borrada, muestra «Elige una clase»;
  - un `ADMIN` también la ve;
  - un sábado, un `MEMBER` la ve elegida con «Pasar lista» deshabilitado;
  - elegir otra a mano funciona y, al volver a montar, vuelve la de la sesión.
- [x] 6.6 Preseleccionar en `components/DiningAttendanceSection.tsx` con `initialClassId` al terminar la carga, solo si el valor local está vacío, hasta que pasen

## 7. Frontend: «Usuarios» (TDD)

- [x] 7.1 Añadir las claves de i18n en `es.json` y `en.json`: columna, «Sin clase por defecto», botón, título del modal con el usuario, etiqueta del desplegable, carga, error y «Reintentar», «Guardar», «Cancelar» y «Esa clase ya no existe»
- [x] 7.2 Escribir los tests que fallan de `components/DefaultClassModal.test.tsx`:
  - pide las clases al abrirse, con estado de carga y error con «Reintentar»;
  - desplegable con etiqueta, «Sin clase por defecto» y `<optgroup>` por curso, con la clase actual elegida;
  - «Cancelar» no envía nada;
  - «Guardar» deshabilita los botones y envía una sola petición;
  - `classNotFound` → «Esa clase ya no existe» con `role="alert"` y recarga las clases;
  - los demás resultados se entregan a la página;
  - pasa `axe`.
- [x] 7.3 Implementar `components/DefaultClassModal.tsx` (react-bootstrap `Modal`, foco al botón que lo abrió al cerrarse) hasta que pasen
- [x] 7.4 Escribir los tests que fallan de `pages/UsersPage.defaultClass.test.tsx`:
  - columna «Clase por defecto» con «1º Primaria · A» o «Sin clase por defecto»;
  - botón solo en las filas `ACTIVE`, también la propia;
  - guardar sustituye la fila;
  - en la fila propia, guardar renueva la sesión;
  - `404` muestra «Este usuario ya no está disponible» y recarga;
  - `403` sigue el camino de la página.
- [x] 7.5 Añadir la columna, el botón y el modal a `pages/UsersPage.tsx` reutilizando el estado de las acciones de fila, hasta que pasen

## 8. Revisar los tests existentes (MANDATORY)

- [x] 8.1 Revisar y actualizar, conservando lo que comprobaban:
  - los tests de backend que comparan los campos exactos de `SchoolUser` y de la respuesta de `refresh`;
  - los dobles de `SchoolUserRepository` y `appDoubles`;
  - los tests de `UsersPage` (columnas y acciones);
  - los de `DiningAttendanceSection` y `DiningPage`;
  - los de `SessionProvider`;
  - el que compara `ERROR_CODES` con el contrato, que debe seguir igual.

## 9. Ejecutar los tests y verificar la base de datos (MANDATORY)

- [x] 9.1 Capturar la línea base de la base de datos (recuentos por tabla en `calendarschool` y en los esquemas de `calendarschool_test`)
- [x] 9.2 Ejecutar los tests tocados y después `npm test` completo con cobertura (mínimos: 90 % backend, 80 % frontend), comprobando el código de salida y que no hay errores «Unhandled»
- [x] 9.3 Ejecutar `npm run lint`, `npm run typecheck --workspaces`, `npm run build` y `npm run api:types:check -w frontend`
- [x] 9.4 Verificar que la base de datos coincide con la línea base, aparte de la migración aplicada, y restaurarla si no
- [x] 9.5 Documentar el resultado en `reports/<fecha>-step-9-unit-test-and-db-verification-clase-por-defecto.md` y marcar el paso solo con los tests en verde y el informe creado

## 10. Pruebas manuales con curl (MANDATORY - AGENT MUST EXECUTE)

- [x] 10.1 Arrancar el backend local y preparar los datos: colegio con `ADMIN`, un `MEMBER` real (por invitación), un curso con dos clases y un segundo colegio con una clase y un usuario
- [x] 10.2 Comprobar con `curl`:
  - `200` al asignar, con `defaultClass` y `Cache-Control: no-store`;
  - `GET /api/users` con la clase y `POST /api/auth/refresh` del `MEMBER` con `defaultClassId`;
  - `200` al quitarla;
  - `400` con `REQUIRED`, `INVALID_FORMAT` y `NOT_FOUND` (clase del otro colegio);
  - `404` con el usuario del otro colegio y con un `id` que no es UUID;
  - `403` al `MEMBER`;
  - `401` sin token;
  - borrar el curso deja `defaultClass: null`.
- [x] 10.3 Comprobar en el log del backend `USER_DEFAULT_CLASS_CHANGED` y `USER_DEFAULT_CLASS_CHANGE_REJECTED` sin nombres ni emails
- [x] 10.4 Borrar los datos creados, comprobar la línea base, parar el backend y comprobar que el puerto 3000 queda libre
- [x] 10.5 Documentar los comandos y respuestas (sin contraseñas, tokens ni datos personales) en `reports/<fecha>-step-10-curl-manual-testing-clase-por-defecto.md`

## 11. E2E con Cypress (MANDATORY - AGENT MUST EXECUTE)

- [x] 11.1 Añadir los recorridos en `cypress/e2e/` (`users.cy.ts` o una spec nueva `defaultClass.cy.ts`):
  - el `ADMIN` asigna una clase a un `MEMBER` creado con `createUser` desde el modal y la fila dice «curso · clase»;
  - el `MEMBER` inicia sesión, abre `/comedor`, ve la clase elegida, elige otra y, al volver a `/comedor`, ve otra vez la asignada;
  - una fila suspendida no tiene el botón.
- [x] 11.2 Ejecutar en modo headless la spec y después `npm run test:e2e` completo
- [x] 11.3 Verificar y restaurar la base de datos de test
- [x] 11.4 Documentar el resultado en `reports/<fecha>-step-11-e2e-cypress-clase-por-defecto.md`

## 12. Documentación (MANDATORY)

- [x] 12.1 Actualizar el estado de US-COMEDOR-8 en `docs/User_Stories_MVP.md` (tabla de módulos) y la línea del comedor en la lista de capacidades de `CLAUDE.md`
- [x] 12.2 Actualizar `docs/Modelo_de_Datos/MODELO_DATOS.md` y `MODELO_DATOS_DIAGRAMA.md` con `users.default_class_id` y su relación con `classes`
- [x] 12.3 Aplicar la skill `update-docs`: actualizar `backend/CLAUDE.md` (la clase por defecto en usuarios y en la sesión, y el orden de bloqueos clase → usuario) y `frontend/CLAUDE.md` (modal de «Usuarios» y preselección en «Pasar lista»)
- [x] 12.4 Verificar que `.claude/settings.json` está en Sonnet con esfuerzo medio, como piden los estándares fuera de la planificación
- [x] 12.5 Ejecutar `graphify update .` y verificar con `openspec validate us-comedor-clase-por-defecto --strict` que el cambio es válido

## 13. Despliegue y comprobación en producción

- [x] 13.1 Abrir la PR con los grupos 0–12 y, tras integrarla la persona usuaria, verificar el despliegue automático (con la migración) y el smoke test
- [x] 13.2 Comprobar en producción:
  - que `/usuarios` y `/comedor` sirven la SPA con la CSP y que el bundle contiene el cambio;
  - que `PUT /api/users/{id}/default-class` responde `401` sin token;
  - que la persona usuaria, con un navegador real, asigna como `ADMIN` una clase por defecto (a sí misma o a un `MEMBER`) y la ve elegida en «Pasar lista».
- [x] 13.3 Documentar el resultado en `reports/<fecha>-step-13-production-clase-por-defecto.md`
