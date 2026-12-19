# Paso 8: pruebas manuales con curl (us-ui-edit-nombres-clicables)

Fecha: 2026-12-19. No hay endpoints nuevos: se comprueban los permisos de los existentes en los que se basa qué rol ve el nombre como enlace.

## Preparación

- Backend local en `:3000` contra la base de desarrollo, arrancado con el `.env` sin los secretos de reCAPTCHA (verificador falso).
- Un colegio nuevo con su `ADMIN` (registro y `POST /api/auth/refresh` para obtener el access token) y un `MEMBER` creado por invitación (`POST /api/invitations` y `POST /api/invitations/accept`) con sesión por `POST /api/auth/login` y `refresh`; el rol devuelto por la sesión del miembro es `MEMBER`.
- Un curso, un profesor, un alumno y una asignatura creados por el `ADMIN`.
- Cabecera `Origin: http://localhost:5173` en todas las peticiones; las contraseñas y los tokens no se reproducen aquí.
- `curl.exe` de Windows no manda UTF-8 en los argumentos (el «º» de «1º Primaria» llegó como carácter de sustitución y el servidor respondió `400 INVALID_CHARACTERS`), así que las peticiones usan nombres sin acentos («1o Primaria», «Garcia», «Ingles»); las reglas de los nombres no dependen de esta historia.

## Comprobaciones y respuestas

| Petición                                           | Respuesta                                    |
| -------------------------------------------------- | -------------------------------------------- |
| `MEMBER`: `GET /api/courses/{id}`                  | `200`                                        |
| `MEMBER`: `PUT /api/courses/{id}`                  | `200` (los dos roles editan cursos)          |
| `MEMBER`: `GET /api/professors/{id}`               | `200`                                        |
| `MEMBER`: `PUT /api/professors/{id}` (cambia el cargo) | `200`                                    |
| `MEMBER`: `GET /api/students/{id}`                 | `200`                                        |
| `MEMBER`: `PUT /api/students/{id}`                 | `200`                                        |
| `MEMBER`: `GET /api/subjects`                      | `200` (la ve, no la edita)                   |
| `MEMBER`: `PUT /api/subjects/{id}`                 | `403 FORBIDDEN` (el nombre es texto para él) |
| `ADMIN`: `PUT /api/subjects/{id}`                  | `200`                                        |
| `MEMBER`: `GET /api/constraints`                   | `200` (la lista de `/reglas` es de lectura para los dos roles) |
| Sin token: `GET /api/courses/{id}`                 | `401 INVALID_SESSION`                        |

Con esto se confirman las decisiones del diseño: el nombre es un enlace para los dos roles en cursos, profesores y alumnos, solo para el `ADMIN` en asignaturas, y en reglas cada rol va a la misma pantalla que su botón «Editar» o «Ver».

## Limpieza

- Se borraron por la API el alumno, el profesor, la asignatura y el curso (`200` los cuatro).
- Se vaciaron con `TRUNCATE` las tablas de `calendarschool` (salvo `_prisma_migrations` y `municipalities`) con los colegios de prueba; los recuentos coinciden con la línea base del paso 7.
- Backend parado y puerto 3000 libre.
