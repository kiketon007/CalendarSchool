## Context

- **Usuarios:** `users` no tiene relación con las clases. La gestión de usuarios (`/api/users`, solo `ADMIN`) tiene tres operaciones de escritura: rol, baja y reactivación. Comparten `ManageSchoolUser` y `PrismaSchoolUserRepository.applyChange`, que bloquea el colegio para la regla «siempre queda un administrador activo». `SchoolUser` es la forma común del listado y de las respuestas de gestión.
- **Sesión:** el login responde `204` y solo `POST /api/auth/refresh` (`RefreshSession`) devuelve los datos del usuario (`SessionUser`). El frontend los guarda en memoria en `SessionProvider`, que expone `refresh()`. `UsersPage` ya lo usa cuando el administrador se cambia su propio rol.
- **Comedor:** `DiningAttendanceSection` (en `/comedor`) pide una vez el estado de hoy y `GET /api/courses`, pinta el desplegable «Clase» con `<optgroup>` por curso y guarda la elección en un `useState('')` local.
- **Borrado de clases:** las clases se borran al editar o borrar su curso, con el curso `FOR UPDATE` y la cascada. Las listas del comedor no tienen clave ajena a la clase (US-COMEDOR-2).

## Goals / Non-Goals

**Goals:**
- Guardar en el usuario una clase por defecto que el `ADMIN` asigna o quita.
- Hacer que llegue a `/comedor` sin peticiones nuevas.
- Que el borrado de la clase deje al usuario sin clase por defecto, sin errores ni bloqueos cruzados.

**Non-Goals:**
- Edición por el propio `MEMBER`.
- Restringir a qué clases pasa lista cada usuario.
- Recordar la última clase elegida.
- Avisar en vivo a otras sesiones abiertas.
- Una ficha de usuario.

## Decisions

### 1. Una columna en `users` con `ON DELETE SET NULL`

`users.default_class_id uuid NULL REFERENCES classes(id) ON DELETE SET NULL`, con índice. Prisma la declara con relación con nombre: `User.defaultClass` / `SchoolClass.defaultForUsers`, `@relation("UserDefaultClass")`.

El índice evita un barrido de `users` en cada borrado de clase. Es la migración aditiva habitual, y no hay `CHECK` a mano: no hay ningún invariante que expresar.

El `SET NULL` resuelve el criterio 10 en la base de datos, igual que el tutor de una clase o la clase de un alumno: borrar la clase o el curso, por la cascada, deja la columna a nulo sin código. Renombrar la clase no la toca.

La pertenencia de la clase al colegio del usuario no se puede expresar con una clave ajena simple (la cadena es clase → curso → colegio). La valida la escritura (decisión 3).

- *Descartado:* una tabla `user_default_classes`. Sería una relación 1–0..1 sin datos propios.
- *Descartado:* guardar la clase en el navegador. Sería por dispositivo y no la asignaría el administrador.

### 2. Endpoint propio: `PUT /api/users/{id}/default-class`

- **Cuerpo:** `{ "classId": uuid | null }`, con `null` para quitarla.
- **Parser** (`parseSetDefaultClassRequest`): sigue a `parseChangeRoleRequest`. Ignora las propiedades desconocidas. Si falta `classId`, devuelve `400` con `REQUIRED`; si no es un UUID ni `null`, `INVALID_FORMAT`.
- **Orden en el router:** `requireRole('ADMIN')` → `id` que no es UUID (`404`) → cuerpo → caso de uso. Es el orden de las otras operaciones de usuarios.
- **Respuesta:** `200` con el `SchoolUser` resultante, como el cambio de rol.

No entra en `ManageSchoolUser` ni en `applyChange`: esa vía bloquea el colegio y pasa por `planUserChange`, cuyas reglas (último administrador, baja propia) no aplican aquí. Va en un caso de uso nuevo, `SetUserDefaultClass`, con su método de repositorio.

- *Descartado:* un `PATCH /api/users/{id}` genérico. No hay más campos editables y abriría preguntas (nombre, email) fuera del alcance.

### 3. Escritura: clase `FOR SHARE` primero, usuario después

`PrismaSchoolUserRepository.setDefaultClass({ schoolId, userId, classId })` hace, en una transacción:
1. Si `classId` no es nulo, `SELECT c.id FROM classes c JOIN courses co ON co.id = c.course_id WHERE c.id = … AND co.school_id = … FOR SHARE OF c`. Sin fila, devuelve `classNotFound`.
2. `SELECT id, default_class_id FROM users WHERE id = … AND school_id = … AND status <> 'DELETED' FOR UPDATE`. Sin fila, devuelve `notFound`.
3. Si el valor no cambia, no escribe. Si cambia, `UPDATE`.
4. Relee el `SchoolUser` (con `passwordResetPending` y la clase) en la misma transacción y devuelve `{ user, previousClassId }`.

**Orden de bloqueos clase → usuario.** Es el mismo orden que el borrado de una clase: la cascada borra la clase y después el `SET NULL` actualiza las filas de `users` que la apuntaban. Bloquear antes al usuario podría interbloquearse con un borrado simultáneo de esa clase si el usuario la tenía asignada. Con este orden, el borrado espera al `FOR SHARE` o lo hace esperar, y si confirma antes, el paso 1 no encuentra la clase.

Con el usuario y la clase inexistentes a la vez, gana el `404` del usuario, como el `404` del curso gana en la carga horaria. Para eso, el repositorio comprueba primero, sin bloqueo, que el usuario es del colegio y no está `DELETED`, y devuelve `notFound` antes de mirar la clase. La transacción vuelve a comprobarlo bajo bloqueo en el paso 2. Una clase que no existe o es de otro colegio es `400` con `NOT_FOUND` en `classId`, el criterio de todas las referencias del cuerpo.

No se bloquea el colegio: no hay ningún invariante entre usuarios.

Los usuarios `SUSPENDED` se aceptan (criterio 12). La interfaz solo ofrece el botón en los activos.

### 4. Lectura: la clase viaja en `SchoolUser` y su `id` en la sesión

- **`SchoolUser`:** gana `defaultClass: { id, name, courseName } | null`, leída en la misma consulta de Prisma del listado (`include` de la clase y del nombre de su curso, sin N+1). La comparten el listado y todas las respuestas de gestión de usuarios, así que la clase no se pierde al cambiar el rol.
- **`SessionUser`** (respuesta de `refresh`): gana solo `defaultClassId: uuid | null`. `/comedor` ya carga las clases, así que el nombre sobra. `RefreshSession` lo lee con la misma consulta del usuario que ya hace. El access token **no** lo lleva: la identidad sigue saliendo de la base de datos, y el `defaultClassId` es un dato de presentación, no de autorización.
- *Descartado:* un `GET /api/users/me` que `/comedor` pidiera al montarse. Es una petición más por pantalla, y la historia pide evitarla.

### 5. `/comedor`: preseleccionar solo si la clase está cargada

Cuando `DiningAttendanceSection` termina de cargar:
- si el `classId` local está vacío y el `defaultClassId` de la sesión aparece entre las clases de `GET /api/courses`, lo usa como valor inicial;
- si no aparece (borrada con la sesión abierta, o de una sesión antigua), deja «Elige una clase».

La elección manual sigue en el estado local y no se guarda. La función pura `initialClassId(courses, defaultClassId)` se prueba aparte. No navega ni pasa lista por sí sola, y `canOpen` sigue igual.

### 6. «Usuarios»: columna, botón y modal

- **Columna «Clase por defecto»:** muestra `courseName · name` (el formato del informe) o «Sin clase por defecto».
- **Botón «Clase por defecto»:** solo en las filas `ACTIVE`, junto a las demás acciones.
- **Modal `DefaultClassModal`:** al abrirse pide `GET /api/courses` (una petición por apertura, con «Reintentar»). Tiene un `<Form.Select>` con etiqueta, `<optgroup>` por curso y la opción «Sin clase por defecto», con la actual elegida. Además:
  - «Cancelar» no envía nada.
  - «Guardar» deshabilita los botones mientras dura la petición.
  - Con `200`, sustituye la fila. Si el usuario es el de la sesión, llama a `refresh()` para que `/comedor` la vea al momento (criterio 7).
  - Con `400` y `NOT_FOUND` en `classId`, avisa dentro del modal de que la clase ya no existe y recarga las clases.
  - `404`, `403`, `503` y la red siguen el camino de las demás acciones de la fila.
- `usersService.setDefaultClass` interpreta por código y no lanza.

### 7. Eventos

- `USER_DEFAULT_CLASS_CHANGED`: lleva `school_id`, `actor_id`, `user_id`, `previous_class_id` y `class_id`. Solo se emite si cambió.
- `USER_DEFAULT_CLASS_CHANGE_REJECTED`: lleva `reason: 'CLASS_NOT_FOUND'`.
- El `404` del usuario no deja evento, como en el resto.
- Nunca nombres de usuario, de clase ni emails.
- No hay códigos de error nuevos.

## Risks / Trade-offs

- [Una sesión abierta ve la clase anterior hasta renovarse (recarga o nuevo login)] → Es lo acordado en la historia (criterio 7). El access token dura 15 min, pero los datos del usuario solo se renuevan con `refresh`, al cargar la aplicación.
- [Clase borrada mientras la sesión tiene su `id`] → `/comedor` solo preselecciona clases que existen en `GET /api/courses` (decisión 5).
- [`SchoolUser` gana un campo] → Las respuestas de usuarios tienen `additionalProperties: false` en el contrato. Se actualizan a la vez el contrato, los tipos generados y los tests que comparan campos exactos.
- [Un borrado masivo de clases actualiza filas de `users`] → Son pocas filas por colegio y hay índice en la columna.

## Migration Plan

1. Migración aditiva `user_default_class`: columna nula, clave ajena `ON DELETE SET NULL` e índice. No reescribe filas, así que el despliegue es compatible con el código anterior.
2. Despliegue habitual: PR, CI y despliegue automático, que aplica la migración.
3. Vuelta atrás: revertir el commit. La columna puede quedarse, porque el código anterior la ignora.

## Open Questions

Ninguna: las cuatro decisiones de la exploración están en la historia.
