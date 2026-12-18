## 0. Preparación: crear la rama (MANDATORY - FIRST STEP)

- [x] 0.1 Crear desde `main` la rama `feature/us-users-modal` con los artefactos de este cambio y la reescritura de US-USERS-MODAL en `docs/User_Stories_MVP.md`
- [x] 0.2 Verificar la rama actual, que el árbol de trabajo solo contiene esos ficheros y que `.claude/settings.json` está en Sonnet con esfuerzo medio al empezar la implementación

## 1. Frontend: textos

- [x] 1.1 Añadir en `es.json` y `en.json` las claves `users.edit.*`:
  - «Editar» y su nombre accesible «Editar a {nombre}»;
  - el título del modal con el usuario;
  - el `legend` «Rol» y las opciones «Administrador» y «Miembro»;
  - la ayuda de la clase por defecto;
  - «Guardar», «Cancelar» y el aviso de guardado parcial «La clase por defecto se ha guardado».

  Reutilizar las claves de `users.defaultClass.*`, `users.passwordReset.*` y `users.errors.*` que sigan sirviendo, y comprobar con `locales.test.ts` que `es` y `en` coinciden.

## 2. Frontend: modal «Editar» (TDD)

- [x] 2.1 Escribir los tests que fallan de `components/EditUserModal.test.tsx` para la presentación:
  - título con el nombre del usuario;
  - `fieldset` «Rol» con dos radios y el rol actual elegido;
  - carga de las clases al abrirse, con estado de carga y error con «Reintentar» y el desplegable deshabilitado;
  - desplegable con «Sin clase por defecto», `<optgroup>` por curso y la clase actual elegida;
  - la ayuda visible enlazada por `aria-describedby`;
  - «Guardar» deshabilitado sin cambios y al deshacer un cambio;
  - pasa `axe`.
- [x] 2.2 Implementar `components/EditUserModal.tsx` (`Modal` siempre montado con `show` y un contenido interior que solo existe abierto, reutilizando la carga de clases de `DefaultClassModal`) hasta que pasen
- [x] 2.3 Escribir los tests que fallan del guardado:
  - solo la clase → una sola petición `setDefaultClass` y cierre;
  - solo el rol → una sola petición `changeRole` y cierre;
  - las dos → la del rol sale después de que la clase responda `200`;
  - cada `200` se entrega a la página (`onUserUpdated`);
  - doble clic → una sola petición, botones deshabilitados y sin poder cerrar mientras envía.
- [x] 2.4 Implementar el guardado en serie con la guarda síncrona (`busyRef`) hasta que pasen
- [x] 2.5 Escribir los tests que fallan de los errores:
  - clase guardada y rol con `lastAdminRequired` → sigue abierto, `role="status"` «La clase por defecto se ha guardado», `role="alert"` del último administrador y «Miembro» sigue elegido;
  - un nuevo «Guardar» envía solo el rol;
  - `classNotFound` → «Esa clase ya no existe», recarga las clases y no envía el rol;
  - `unavailable` en la clase o en el rol → aviso genérico en el modal;
  - `notFound` → `onGone`; `forbidden` → `onForbidden`;
  - «Cancelar», la «×» y Escape cierran sin enviar nada.
- [x] 2.6 Implementar los errores y el cierre hasta que pasen
- [x] 2.7 Escribir los tests que fallan del restablecimiento:
  - «Restablecer contraseña» envía al momento, conserva el borrador y muestra `GeneratedLinkPanel` dentro del modal;
  - con el enlace a la vista, Escape y el clic fuera no cierran y la «×», «Cancelar» y «Guardar» están deshabilitados;
  - «Hecho» descarta el enlace, deja el modal abierto con el borrador y vuelve a habilitar el cierre;
  - «Revocar restablecimiento» solo con `passwordResetPending`, envía al momento y descarta el enlace si estaba a la vista;
  - `userNotActive` y los fallos genéricos muestran su aviso dentro del modal;
  - doble clic → una sola petición.
- [x] 2.8 Implementar el restablecimiento en el modal (`backdrop="static"` y `keyboard={false}` mientras hay enlace o petición en curso) hasta que pasen

## 3. Frontend: página «Usuarios» (TDD)

- [x] 3.1 Escribir los tests que fallan de `pages/UsersPage`:
  - las filas `ACTIVE` solo ofrecen «Editar» y «Dar de baja» (la propia, solo «Editar»), y las `SUSPENDED` solo «Reactivar»;
  - «Editar» abre el modal del usuario y el foco vuelve a su botón al cerrarlo;
  - `onUserUpdated` sustituye la fila sin pedir la lista;
  - en la fila propia, guardar la clase o quitarse el rol renueva la sesión;
  - el restablecimiento marca «Restablecimiento pendiente» en la fila;
  - `onGone` muestra «Este usuario ya no está disponible» y recarga;
  - `onForbidden` sigue el camino de la página;
  - `GeneratedLinkPanel` ya no se pinta sobre la tabla.
- [x] 3.2 Cambiar `pages/UsersPage.tsx` (quitar los botones de rol, clase y restablecimiento de la fila, montar `EditUserModal` y mover el estado del enlace al modal) hasta que pasen
- [x] 3.3 Eliminar `components/DefaultClassModal.tsx` y su test, y retirar de `es.json` y `en.json` las claves que ya no use nadie (`users.actions.makeAdmin`/`makeMember` y las del botón de la fila)

## 4. Revisar los tests existentes (MANDATORY)

- [x] 4.1 Revisar y actualizar, conservando lo que comprobaban:
  - los tests de `UsersPage` de acciones, restablecimiento y clase por defecto (`UsersPage*.test.tsx`), que pasan a abrir el modal;
  - los que buscan botones por nombre dentro y fuera del diálogo (`within(dialog)`);
  - los de `GeneratedLinkPanel` e invitaciones, que no deben cambiar.

## 5. Ejecutar los tests y verificar la base de datos (MANDATORY)

- [x] 5.1 Capturar la línea base de la base de datos (recuentos por tabla en `calendarschool` y en los esquemas de `calendarschool_test`)
- [x] 5.2 Ejecutar los tests tocados y después `npm test` completo con cobertura (mínimos: 90 % backend, 80 % frontend), comprobando el código de salida y que no hay errores «Unhandled»
- [x] 5.3 Ejecutar `npm run lint`, `npm run typecheck --workspaces`, `npm run build` y `npm run api:types:check -w frontend`
- [x] 5.4 Verificar que la base de datos coincide con la línea base y restaurarla si no
- [x] 5.5 Documentar el resultado en `reports/<fecha>-step-5-unit-test-and-db-verification-users-modal.md` y marcar el paso solo con los tests en verde y el informe creado

## 6. Pruebas manuales con curl (MANDATORY - AGENT MUST EXECUTE)

No hay endpoints nuevos: se comprueba con `curl` el comportamiento de los existentes del que depende el diseño.

- [x] 6.1 Arrancar el backend local y preparar un colegio con un único `ADMIN`, un `MEMBER` y un curso con una clase
- [x] 6.2 Comprobar con `curl`:
  - `PUT /api/users/{id}/default-class` del propio `ADMIN` responde `200` y después su cambio a `MEMBER` responde `409 LAST_ADMIN_REQUIRED`, con la clase guardada (el guardado parcial);
  - repetir la misma clase responde `200` sin cambios (idempotencia);
  - el cambio de rol al rol actual responde `200` sin cambios;
  - con un `MEMBER` recién degradado, una petición posterior responde `403` (el motivo del orden clase → rol).
- [x] 6.3 Borrar los datos creados, comprobar la línea base, parar el backend y comprobar que el puerto 3000 queda libre
- [x] 6.4 Documentar los comandos y respuestas (sin contraseñas, tokens ni datos personales) en `reports/<fecha>-step-6-curl-manual-testing-users-modal.md`

## 7. E2E con Cypress (MANDATORY - AGENT MUST EXECUTE)

- [x] 7.1 Adaptar `cypress/e2e/users-management.cy.ts`: ascender a un `MEMBER` desde el modal, el aviso del último administrador dentro del modal y pasarse a `MEMBER` habiendo otro administrador hasta `/onboarding`; la baja y la reactivación no cambian
- [x] 7.2 Adaptar `cypress/e2e/defaultClass.cy.ts`: asignar la clase desde el modal «Editar», la fila con «curso · clase» y la fila suspendida sin «Editar»
- [x] 7.3 Adaptar `cypress/e2e/password-reset.cy.ts`: generar el enlace desde el modal, comprobar que Escape no lo cierra, copiarlo, pulsar «Hecho» y seguir el recorrido de siempre
- [x] 7.4 Ejecutar en modo headless las tres specs y después `npm run test:e2e` completo
- [x] 7.5 Verificar y restaurar la base de datos de test
- [x] 7.6 Documentar el resultado en `reports/<fecha>-step-7-e2e-cypress-users-modal.md`

## 8. Documentación (MANDATORY)

- [x] 8.1 Actualizar el estado de US-USERS-MODAL en `docs/User_Stories_MVP.md` (tabla de módulos) y la línea de usuarios en la lista de capacidades de `CLAUDE.md`
- [x] 8.2 Aplicar la skill `update-docs`: actualizar `frontend/CLAUDE.md` («Acciones sobre usuarios», «Restablecer la contraseña» y la parte de `/usuarios` de «Clase por defecto»)
- [x] 8.3 Verificar que `.claude/settings.json` está en Sonnet con esfuerzo medio
- [x] 8.4 Ejecutar `graphify update .` y verificar con `openspec validate us-users-modal --strict` que el cambio es válido

## 9. Despliegue y comprobación en producción

- [ ] 9.1 Abrir la PR con los grupos 0–8 y, tras integrarla la persona usuaria, verificar el despliegue automático y el smoke test
- [ ] 9.2 Comprobar en producción que `/usuarios` sirve la SPA con la CSP y que el bundle contiene el cambio, y que la persona usuaria, con un navegador real, edita un usuario desde el modal
- [ ] 9.3 Documentar el resultado en `reports/<fecha>-step-9-production-users-modal.md`
