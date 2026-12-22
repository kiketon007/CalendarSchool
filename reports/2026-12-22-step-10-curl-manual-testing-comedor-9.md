# Paso 10: pruebas manuales con curl (us-comedor-9-pasar-lista-tipo-comida)

Fecha: 2026-12-22. Backend local en `:3000` contra la base de desarrollo, sin claves de reCAPTCHA (captcha falso) y con `curl` (sin tokens ni contraseñas en este informe).

## Preparación

Dos colegios nuevos (A y B). En A: calendario vigente que incluye hoy, tipos «Sin gluten» y «Vegetariana», un curso con la clase A y tres alumnos: Ana (comedor, beca y «Sin gluten»), Luis (comedor, sin tipo) y Pablo (con «Vegetariana», al que después se le quita el comedor con un `PUT`: conserva el tipo).

## Resultados

| Petición                                                        | Resultado                                                          |
| --------------------------------------------------------------- | ------------------------------------------------------------------ |
| `POST /api/dining/calendars` (vigente)                          | `201`                                                              |
| `GET` del panel de hoy: `students`                              | `200`: Luis `null`; Ana `{ Sin gluten, blue }`                     |
| `GET` del panel: `addableStudents`                              | Pablo con `Vegetariana` (aunque no tiene comedor)                  |
| Cuerpo del panel con `scholarship`, `observations` o `foodType` | 0 coincidencias                                                    |
| `Cache-Control: no-store`                                       | presente                                                           |
| `PUT` que añade a Pablo y marca a Ana                           | `200`: Pablo `added: true` con `Vegetariana`; Ana `attended: true` |
| `PATCH /api/meal-types/{id}` color a `orange` y `GET` del panel | `200`; Ana pasa a `orange`                                         |
| Panel de mañana                                                 | `200`, `status: FUTURE`, listas vacías                             |
| Sin token                                                       | `401`                                                              |
| Colegio B pide el panel de la clase de A                        | `404`                                                              |
| `classId` que no es UUID                                        | `404`                                                              |
| Fecha `2026-02-30`                                              | `400`                                                              |

## Log

Los nombres de los alumnos y de los tipos no aparecen en ningún evento `STUDENT_*` ni `DINING_ATTENDANCE_*` (0 coincidencias). Los únicos textos con un nombre de tipo son los `MEAL_TYPE_CREATED` del catálogo, que lo llevan por diseño (US-CONFIG-MEALS).

## Limpieza

Se vaciaron los colegios creados y los intentos de límite de tasa de la base de desarrollo, que vuelve a su línea base (`_prisma_migrations` 28 y `municipalities` 542). Backend parado y puertos 3000, 3001 y 4173 libres.

## Incidencias

- El `.env` local trae claves reales de reCAPTCHA, así que el registro con el token falso daba `422 CAPTCHA_FAILED`. Se arrancó el backend con una copia del `.env` sin esas dos variables (con ellas vacías la configuración es inválida).
- Los primeros intentos fallidos agotaron el límite de registro (`429`); se vació `rate_limit_attempts` antes de repetir.
