# Paso 10: pruebas manuales con curl (us-config-meals-catalog-student)

Fecha: 2026-12-22. Backend compilado en `:3000` contra la base de desarrollo, con el `.env` sin los secretos de reCAPTCHA (verificador falso). Dos colegios nuevos (A y B), cada uno con su `ADMIN` (registro y `POST /api/auth/refresh`). Los tokens y las contraseñas no se reproducen aquí; los identificadores se abrevian. Los acentos van como escapes JSON (`í`) porque `curl.exe` en Windows no manda UTF-8 en los argumentos.

## Comprobaciones y respuestas

| Petición                                                                             | Respuesta                                                             |
| ------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| A: `POST /api/meal-types` «Vegetariana» y «Sin gluten»; B: «Halal»                   | `201`, `201` y `201`                                                  |
| A: `POST /api/students` con comedor y `mealTypeId` de «Vegetariana»                  | `201` con `mealType` `{ id, name: Vegetariana, color: blue }`         |
| A: `GET /api/students/{id}`                                                          | `200` con `mealType` «Vegetariana» `blue` y `Cache-Control: no-store` |
| A: `PUT` con el tipo «Sin gluten»                                                    | `200` con `mealType` «Sin gluten»                                     |
| A: `PUT` con `cafeteria: false` y el tipo de B                                       | `200`, se ignora y conserva «Sin gluten»                              |
| A: `PUT` con `mealTypeId: null`                                                      | `200` con `mealType: null`                                            |
| A: `POST` con el tipo de B                                                           | `400` con `mealTypeId` `NOT_FOUND`                                    |
| A: `POST` con un UUID inexistente                                                    | `400` con `mealTypeId` `NOT_FOUND`                                    |
| A: `POST` con `mealTypeId: "Vegetariana"`                                            | `400` con `mealTypeId` `INVALID_FORMAT`                               |
| A: `POST` con `foodType: "Vegetariana"` (campo antiguo)                              | `201` con `mealType: null` (se ignora)                                |
| A: `PUT` con el tipo de B                                                            | `400` con `mealTypeId` `NOT_FOUND`                                    |
| A: `PATCH /api/meal-types/{id}` color de «Sin gluten» a `orange`, y `GET` del alumno | `200` y el alumno muestra `orange`                                    |
| B: `GET` del alumno de A                                                             | `404`                                                                 |
| Sin token: `GET /api/meal-types`, `POST /api/students`, `PUT /api/students/{id}`     | `401` las tres                                                        |

El `GET /api/meal-types` de un `MEMBER` (`200`) y su `403` en `POST` y `PATCH` no se repitieron con curl porque crear un miembro exige el flujo de invitación: los cubren la ruta (`mealTypesRoute.test.ts`), el test de integración HTTP (`mealTypes.int.test.ts`, `students.int.test.ts`) y el E2E de Cypress.

## Log

Los eventos de alumnos del backend son `STUDENT_CREATED` (2), `STUDENT_CREATION_REJECTED` (2, `reason: meal_type_not_found`), `STUDENT_UPDATED` (4, con `changed_fields` como `["mealTypeId"]` o `["cafeteria"]`) y `STUDENT_UPDATE_REJECTED` (1, `meal_type_not_found`). Ninguno contiene el id ni el nombre de un tipo de comida (comprobado con `grep` de los tres ids y de «Vegetariana», «Sin gluten» y «Halal»: 0 coincidencias); solo `MEAL_TYPE_CREATED` del catálogo lleva el nombre, sin alumnos.

## Limpieza

- Se vaciaron con `TRUNCATE` las tablas de `calendarschool` (salvo `_prisma_migrations` y `municipalities`); los recuentos coinciden con la línea base del paso 9 (`_prisma_migrations` 28 y `municipalities` 542).
- Backend parado; el puerto 3000 queda libre. Borrados el `.env` temporal y el log del backend.
