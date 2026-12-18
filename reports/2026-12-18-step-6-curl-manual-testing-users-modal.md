# Paso 6: pruebas manuales con curl (us-users-modal)

Fecha: 2026-12-18. No hay endpoints nuevos: se comprueba el comportamiento de los existentes del que depende el diseño del modal «Editar».

## Preparación

- Backend local en `:3000` contra la base de desarrollo, arrancado con el `.env` sin los secretos de reCAPTCHA (verificador falso).
- Un colegio nuevo con un único `ADMIN` (registro y `POST /api/auth/refresh` para obtener el access token), un curso «1º Primaria» con la clase `A` y un `MEMBER` creado por invitación (`POST /api/invitations` y `POST /api/invitations/accept`).
- Cabecera `Origin: http://localhost:5173` en todas las peticiones; las contraseñas y los tokens no se reproducen aquí.

## Comprobaciones y respuestas

| Petición | Respuesta |
|---|---|
| `POST /api/courses` (curso con la clase `A`) | `201` |
| `PUT /api/users/{admin}/default-class` con la clase `A` (único `ADMIN`, sobre sí mismo) | `200`, clase `A` |
| `PUT /api/users/{admin}/role` con `MEMBER` (único `ADMIN`) | `409 LAST_ADMIN_REQUIRED` |
| `GET /api/users` | el `ADMIN` conserva el rol `ADMIN` y la clase `A` (guardado parcial) |
| `PUT /api/users/{admin}/default-class` con la misma clase | `200`, sin cambios (idempotente) |
| `PUT /api/users/{admin}/role` con `ADMIN` (el rol actual) | `200`, sin cambios |
| `PUT /api/users/{member}/role` con `ADMIN` | `200`, ahora hay dos administradores |
| `PUT /api/users/{admin}/role` con `MEMBER` (hay otro administrador) | `200`, rol `MEMBER` y clase `A` conservada |
| `PUT /api/users/{admin}/default-class` con `{"classId": null}` y el mismo token | `403 FORBIDDEN` |

El último caso es el motivo de enviar la clase antes que el rol: tras quitarse el rol de administrador, cualquier petición posterior de ese usuario es `403`.

## Limpieza

- Se borraron los datos creados (colegios, usuarios, curso, clase, enlaces y sesiones de las pruebas) de `calendarschool`; los recuentos coinciden con la línea base (`_prisma_migrations` 25 y `municipalities` 542, el resto a 0).
- Backend parado y puerto 3000 libre (comprobado con `netstat`).
