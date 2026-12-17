# Step 10 Report - Manual Endpoint Testing with curl (us-comedor-clase-por-defecto)

- Date: 2026-12-17
- Change: us-comedor-clase-por-defecto
- Agent: Claude Sonnet 5.5

Operación nueva: `PUT /api/users/{id}/default-class` (solo `ADMIN`), y la clase por defecto en `GET /api/users` y en `POST /api/auth/refresh`.

## Entorno
Backend local en `:3000` con un fichero de entorno temporal (la plantilla `.env.example` sin secretos de reCAPTCHA, que activa el verificador falso) sobre la base `calendarschool` migrada y vacía. El recorrido registra dos colegios con su administrador, crea un curso «Primero» con las clases A y B en el primero y otro con la clase A en el segundo, y da de alta una `MEMBER` real por invitación (generar, aceptar e iniciar sesión).

## Resultados

| Caso | Respuesta |
|---|---|
| Asignar la clase A a la `MEMBER` | `200`, `defaultClass` con `id`, `name` «A» y `courseName` «Primero» |
| `POST /api/auth/refresh` de la `MEMBER` | `defaultClassId` igual al de A |
| `GET /api/users` | la misma `defaultClass` en la fila de la `MEMBER` |
| Asignar la misma clase otra vez | `200`, con `Cache-Control: no-store` (sin evento en el log) |
| El administrador se asigna a sí mismo la clase B | `200`; su refresh trae `defaultClassId` de B |
| Quitar con `{"classId":null}` | `200`, `defaultClass: null` |
| Cuerpo `{}` | `400` `VALIDATION_ERROR` con `REQUIRED` en `classId` |
| `classId` que no es UUID | `400` con `INVALID_FORMAT` en `classId` |
| Clase de otro colegio | `400` con `NOT_FOUND` en `classId` |
| Clase inexistente | `400` con `NOT_FOUND` en `classId` |
| Usuario de otro colegio con una clase inexistente | `404` `NOT_FOUND` (gana el usuario) |
| Id de usuario que no es UUID | `404` `NOT_FOUND` |
| Sin token | `401` |
| `MEMBER` a sí misma, a otro usuario o con id y cuerpo inválidos | `403` `FORBIDDEN` las tres |
| Usuario `SUSPENDED`: cambiarle la clase | `200` (la clase pasa a B) |
| Reactivarlo | `200`, conserva la clase B |
| Borrar el curso | `200`; después `defaultClass: null` en el listado y `defaultClassId: null` en el refresh del administrador, sin error y con los usuarios intactos |

## Eventos del log
El log del backend (65 líneas, tres pasadas del recorrido) lleva `USER_DEFAULT_CLASS_CHANGED` (con `school_id`, `actor_id`, `user_id`, `previous_class_id` y `class_id`) y `USER_DEFAULT_CLASS_CHANGE_REJECTED` con `reason` `CLASS_NOT_FOUND`. No aparece ningún nombre, apellido, email ni nombre de curso o colegio: la búsqueda de cada uno da 0 coincidencias. Asignar la misma clase, el `404` del usuario y los `403` no dejan evento.

## Limpieza
- Se paró el backend (PID del proceso que escuchaba en el puerto 3000) y el puerto quedó libre.
- Se vaciaron con `TRUNCATE … CASCADE` todas las tablas de `calendarschool` salvo `_prisma_migrations` y `municipalities`, y los intentos de límite de peticiones.
- Comprobación posterior: 27 tablas; users, schools, classes y courses a 0, igual que la línea base; `municipalities` conserva sus 542 filas.
- No se guardan contraseñas ni tokens en este informe; se borraron las cookies, los cuerpos y el fichero de entorno temporales.

## Incidencias del recorrido (no del cambio)
- Las dos primeras pasadas del script fallaron por el propio script: los textos con `º` y `ñ` se enviaban mal codificados desde Git Bash (`400` al crear el curso y al aceptar la invitación) y los identificadores de las clases se leían de `data.classes` en lugar de `data.course.classes`. Se pasó a datos ASCII y se corrigió la ruta; los resultados de arriba son los de la tercera pasada. Cada pasada se limpió antes de la siguiente.

## Outcome
- Step 10 status: PASS
