# Paso 5: pruebas manuales con curl (us-ui-menu)

Fecha: 2026-12-20. No hay endpoints nuevos ni cambios de backend: se comprueba que las rutas del menú se sirven y que el rol de la sesión, que decide si se pinta «Administración», no cambia.

## Preparación

- Backend local en `:3000` contra la base de desarrollo, arrancado con el `.env` sin los secretos de reCAPTCHA (verificador falso), y el build del frontend servido con `vite preview` en `:4173`.
- Un colegio nuevo con su `ADMIN` (registro y `POST /api/auth/refresh`) y un `MEMBER` creado por invitación (`POST /api/invitations` y `POST /api/invitations/accept`), con sesión por `POST /api/auth/login` y `refresh`.
- Cabecera `Origin: http://localhost:5173` en las peticiones a la API; las contraseñas y los tokens no se reproducen aquí.

## Comprobaciones y respuestas

| Petición                                                      | Respuesta                                        |
| ------------------------------------------------------------- | ------------------------------------------------ |
| `GET /onboarding` (preview)                                   | `200` con `Content-Security-Policy`              |
| `GET /comedor`                                                | `200` con `Content-Security-Policy`              |
| `GET /comedor/asistencia/<uuid>`                              | `200` con `Content-Security-Policy`              |
| `GET /cursos`                                                 | `200` con `Content-Security-Policy`              |
| Bundle `assets/index-XCgHpqAt.js`, búsqueda de `"Inicio"`     | 0 coincidencias (la etiqueta del menú ya no existe) |
| `POST /api/auth/refresh` del `ADMIN`                          | rol `ADMIN`                                      |
| `POST /api/auth/refresh` del `MEMBER`                         | rol `MEMBER`                                     |
| `MEMBER`: `GET /api/users`                                    | `403`                                            |
| `ADMIN`: `GET /api/users`                                     | `200`                                            |

Con esto se confirma que las rutas de «Comedor» (incluida su subruta de asistencia) y la portada se sirven como SPA, y que la sesión sigue distinguiendo los dos roles para el grupo «Administración».

## Limpieza

- Se vaciaron con `TRUNCATE` las tablas de `calendarschool` (salvo `_prisma_migrations` y `municipalities`) con el colegio de prueba; los recuentos coinciden con la línea base del paso 4.
- Backend y `vite preview` parados; los puertos 3000 y 4173 quedan libres.
