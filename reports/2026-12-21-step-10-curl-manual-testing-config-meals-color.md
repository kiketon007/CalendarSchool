# Paso 10: pruebas manuales con curl (us-config-meals-color)

Fecha: 2026-12-21. Backend compilado en `:3000` contra la base de desarrollo, con el `.env` sin los secretos de reCAPTCHA (verificador falso). Dos colegios nuevos (A y B), cada uno con su `ADMIN` (registro y `POST /api/auth/refresh`). Los tokens y las contraseñas no se reproducen aquí; los identificadores se abrevian.

## Comprobaciones y respuestas

| Petición                                                              | Respuesta                                                        |
| --------------------------------------------------------------------- | ---------------------------------------------------------------- |
| A: `POST /api/meal-types` «Halal», «Sin gluten», «Vegetariana»        | `201` con `blue`, `indigo` y `purple`                            |
| A: `GET /api/meal-types`                                              | `200` con los tres y su `color`                                  |
| A: `PATCH /{Vegetariana}` `{"color":"orange"}`                        | `200`, color `orange`                                            |
| A: `PATCH /{Vegetariana}` `{"color":"orange"}` otra vez               | `200` (idempotente)                                              |
| A: `PATCH /{Halal}` `{"color":"orange"}` (lo usa Vegetariana)         | `409 MEAL_TYPE_COLOR_IN_USE`                                     |
| A: `PATCH` con `magenta`, con `3` y con `{}`                          | `400` con `details` `color` `INVALID_FORMAT`, `INVALID_FORMAT` y `REQUIRED` |
| A: `PATCH` a un UUID inexistente y a `no-es-uuid`                     | `404 NOT_FOUND` («El tipo de comida no existe») en los dos       |
| B: `PATCH` a un tipo de A                                             | `404 NOT_FOUND`, igual que el inexistente                        |
| `PATCH` sin token                                                     | `401 INVALID_SESSION`                                            |
| B: `POST` «Halal»                                                     | `201` con `blue` (cada colegio empieza la paleta)                |
| A: nueve altas más hasta tener 12                                     | nueve `201`; los 12 colores, todos distintos                     |
| A: `POST` «Kosher» (el 13.º)                                          | `409 MEAL_TYPE_LIMIT_REACHED`                                    |
| A: `POST` «halal» con los 12 colores en uso                           | `409 MEAL_TYPE_ALREADY_EXISTS` (manda el nombre repetido)        |

El `403` de un `MEMBER` en el `PATCH` (antes de mirar el `id` y el cuerpo) no se repitió con curl porque crear un miembro exige el flujo de invitación: lo cubren la ruta (`mealTypesRoute.test.ts`) y el test de integración HTTP (`mealTypes.int.test.ts`, «answers 403 to a MEMBER…»).

## Log

El log del backend contiene `MEAL_TYPE_CREATED` (con `name` y `color`), `MEAL_TYPE_COLOR_CHANGED` (con `previous_color` y `color`, incluido el mismo color) y `MEAL_TYPE_COLOR_CHANGE_REJECTED` (`color_in_use`); sin correos, contraseñas ni datos de alumnos.

## Limpieza

- Se vaciaron con `TRUNCATE` las tablas de `calendarschool` (salvo `_prisma_migrations` y `municipalities`); los recuentos coinciden con la línea base del paso 9 (`_prisma_migrations` 27 y `municipalities` 542).
- Backend parado; el puerto 3000 queda libre.
