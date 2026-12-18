## Why

En `/usuarios` cada fila activa acumula cinco botones sueltos («Hacer administrador» o «Hacer miembro», «Dar de baja», «Clase por defecto», «Restablecer contraseña» y, si hay uno pendiente, «Revocar restablecimiento»), lo que hace la tabla ancha y difícil de leer. US-USERS-MODAL (`docs/User_Stories_MVP.md`, módulo «Administración y mejoras de navegación», validada por el responsable de producto el 2026-12-18; PRD §3, gestión de usuarios del colegio) pide reunir la edición de un usuario en un único modal.

## What Changes

- **Fila de un usuario `ACTIVE`:** solo «Editar» (nombre accesible «Editar a {nombre}») y «Dar de baja» (que sigue sin aparecer en la fila propia). Las filas `SUSPENDED` siguen ofreciendo solo «Reactivar». Se quitan de la fila «Hacer administrador»/«Hacer miembro», «Clase por defecto», «Restablecer contraseña» y «Revocar restablecimiento»; la insignia «Restablecimiento pendiente» y la columna «Clase por defecto» se quedan.
- **Modal «Editar»** (sustituye a `DefaultClassModal`):
  - **Rol:** dos botones de radio, «Administrador» y «Miembro», en un `fieldset` con `legend` «Rol».
  - **Clase por defecto:** el desplegable de US-COMEDOR-8 (clases por curso y «Sin clase por defecto») con un texto de ayuda siempre visible, ligado por `aria-describedby`.
  - **«Guardar»:** deshabilitado sin cambios; envía **primero la clase y después el rol**, solo lo que difiere, con los endpoints que ya existen. Si los dos salen bien, cierra el modal. Si la clase se guarda y el rol no, el modal sigue abierto y dice qué se ha guardado y qué no; un nuevo «Guardar» envía lo que aún difiere. Si la clase falla, no se envía el rol.
  - **«Restablecer contraseña» y «Revocar restablecimiento»:** actúan al momento, sin esperar a «Guardar» y sin perder el borrador. El enlace generado se muestra **dentro del modal** con `GeneratedLinkPanel`, que deja de pintarse sobre la tabla.
  - **Con el enlace a la vista el modal no se cierra:** Escape y el clic fuera no hacen nada, y la «×», «Cancelar» y «Guardar» están deshabilitados; solo «Hecho» descarta el enlace y el modal sigue abierto.
- Se sustituye la casilla «Hacer miembro» y el icono de información de la petición original por los radios y el texto de ayuda (decisiones de la exploración, ya reflejadas en la historia).

Fuera de alcance:
- un endpoint nuevo o una operación atómica de rol y clase (`PATCH /api/users/{id}`);
- editar nombre, apellidos o email del usuario;
- cambiar la baja o la reactivación, que siguen en la fila;
- cualquier cambio de backend, de `docs/api-spec.yml` o del modelo de datos.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `school-users`: las acciones de la fila se reducen a «Editar» y «Dar de baja»; el cambio de rol y la clase por defecto se hacen en el modal «Editar», con orden de envío y guardado parcial; el E2E de gestión de usuarios cambia de rol desde el modal.
- `password-reset`: «Restablecer contraseña» y «Revocar restablecimiento» pasan de la fila al modal «Editar», y el panel del enlace se pinta dentro del modal, que no se cierra mientras está a la vista.

## Impact

- **Frontend:**
  - `pages/UsersPage.tsx` (acciones de la fila, estado del modal y del enlace);
  - un componente nuevo de modal de edición, que reutiliza la carga de clases de `components/DefaultClassModal.tsx` y sustituye a este;
  - `components/GeneratedLinkPanel.tsx` sin cambios de comportamiento, montado dentro del modal;
  - `usersService` sin cambios;
  - i18n `es.json` y `en.json` (claves nuevas del modal y retirada de las que dejan de usarse).
- **Tests:** unitarios de `UsersPage` y del modal; E2E `users-management.cy.ts`, `defaultClass.cy.ts` y `password-reset.cy.ts`.
- **Documentación:** `frontend/CLAUDE.md` (acciones sobre usuarios, restablecimiento y clase por defecto).
- Sin cambios de backend, contrato API, modelo de datos ni infraestructura.
