## Why

Para pasar lista en el comedor, cada persona usuaria elige cada día su clase en el desplegable «Clase» de `/comedor`, aunque casi siempre es la misma. US-COMEDOR-8 (`docs/User_Stories_MVP.md`, PRD §3 «Comedor»: asistencia diaria) pide que el administrador asigne a cada usuario una clase por defecto y que `/comedor` la tenga ya elegida, sin impedir elegir otra.

## What Changes

- **Modelo de datos:** `users.default_class_id`, opcional, con clave ajena a `classes` y `ON DELETE SET NULL`. Al borrar la clase o su curso, el usuario se queda sin clase por defecto.
- **API:**
  - endpoint nuevo `PUT /api/users/{id}/default-class`, solo `ADMIN`, con el cuerpo `{ "classId": uuid | null }`;
  - una clase que no existe o es de otro colegio da `400 VALIDATION_ERROR` con `NOT_FOUND` en `classId`;
  - un usuario que no es del colegio da `404`;
  - evento `USER_DEFAULT_CLASS_CHANGED` sin nombres ni emails.
- **Respuestas:**
  - `SchoolUser` (listado y respuestas de gestión de usuarios) gana `defaultClass: { id, name, courseName } | null`;
  - `SessionUser`, el usuario de `POST /api/auth/refresh`, gana `defaultClassId: uuid | null`.
- **«Usuarios»:**
  - columna «Clase por defecto» («1º Primaria · A» o «Sin clase por defecto»);
  - en la fila de cada usuario activo, un botón «Clase por defecto» que abre un modal con las clases agrupadas por curso y «Sin clase por defecto»;
  - si el administrador cambia la suya, la sesión se renueva al momento.
- **`/comedor`:** «Pasar lista» preselecciona la clase de la sesión si está entre las clases cargadas. Si no hay clase o ya no existe, muestra «Elige una clase». Elegir otra a mano no se guarda.

Fuera de alcance:
- que un `MEMBER` edite su propia clase;
- recordar la última clase elegida;
- restringir a qué clases pasa lista cada usuario;
- avisar en vivo a una sesión abierta de que su clase cambió (llega al renovar la sesión o recargar);
- una ficha de usuario.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `school-users`: el usuario del colegio lleva su clase por defecto; endpoint para asignarla o quitarla; columna, botón y modal en la página de usuarios; evento de log.
- `session-management`: la renovación del access token devuelve `defaultClassId` en los datos del usuario.
- `dining-attendance`: la sección «Pasar lista» preselecciona la clase por defecto del usuario de la sesión.

## Impact

- **Backend:**
  - `prisma/schema.prisma` y una migración aditiva (columna, clave ajena e índice);
  - dominio y repositorio de usuarios (`SchoolUser`, `PrismaSchoolUserRepository`);
  - caso de uso nuevo en `application/users/` con su parser;
  - `usersRouter`, `RefreshSession` y el `errorHandler` (sin códigos de error nuevos).
- **Frontend:**
  - `UsersPage` con un modal nuevo, `usersService` y el tipo de sesión;
  - `DiningAttendanceSection`;
  - i18n es/en.
- **Contrato:** `docs/api-spec.yml` (endpoint, `SchoolUser`, `SessionUser`) y los tipos generados.
- **Documentación:** `docs/Modelo_de_Datos/MODELO_DATOS.md` y su diagrama.
- **Tests:** unitarios, integración y E2E de usuarios y del comedor.
- Sin infraestructura nueva. La migración se aplica en el despliegue habitual y no reescribe filas.
