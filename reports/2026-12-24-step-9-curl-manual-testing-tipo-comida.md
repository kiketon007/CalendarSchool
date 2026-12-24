# Step 9 Report - Manual Endpoint Testing with curl

- Date: 2026-12-24
- Change: us-config-meals-d-f-comedor-19-tipo-comida
- Agent: Claude

## Environment
- Backend compilado (`backend/dist/server.js`) en el puerto 3011 con la base `calendarschool_test`, captcha falso, `LOG_LEVEL=info` y `BUSINESS_DATE_OVERRIDE=2026-12-18`; el servidor de desarrollo del puerto 3000 no se tocó.
- Dos colegios (A con un `ADMIN` y un `MEMBER`, B con un `ADMIN`), dos tipos de comida en A («Normal» y «Vegetariana») y uno en B, un curso con una clase, un calendario del comedor y alumnos con y sin comedor. Sin contraseñas, tokens ni datos personales en este informe.

## Results
- **`PATCH /api/meal-types/{id}`:**
  - `{}` → `400` con `color` `REQUIRED`; `isDefault` `"yes"` o `null` → `400` con `isDefault` `INVALID_FORMAT`.
  - Marcar «Normal» → `200` y `GET` lo lista con `isDefault: true`; repetirlo → `200` (idempotente); marcar «Vegetariana» → `200` y «Normal» deja de serlo; quitarlo → `200` y ninguno lo es.
  - Color y predeterminado juntos → `200`; con un color en uso → `409 MEAL_TYPE_COLOR_IN_USE` y el predeterminado no cambia.
  - El colegio B marca el suyo y el de A no cambia; el `id` de un tipo de B desde A → `404`; `MEMBER` → `403` (y su `GET` ve `isDefault`); sin token → `401`.
- **Alumnos:**
  - Con comedor y sin tipo, o con `null` → `400` `mealTypeId` `REQUIRED`; `PUT` con comedor y sin tipo → `400` `REQUIRED`; con un tipo de otro colegio → `400` `NOT_FOUND`.
  - Sin comedor: formato inválido → `400` `INVALID_FORMAT`; un tipo de otro colegio → `400` `NOT_FOUND`; con tipo → `201` con `mealType` y `scholarship` `null`; sin tipo → `201` con `mealType` `null`.
  - `PUT` sin comedor y sin `mealTypeId` → conserva «Vegetariana»; con `null` → lo quita; con un UUID → lo cambia.
  - Un alumno de comedor anterior sin tipo (insertado en la base) se lee (`200`, `mealType` `null`) y aparece en el listado, y un `PUT` que solo cambia el nombre responde `400` `REQUIRED`.
- **Pasar lista (`PUT …/days/{fecha}`):**
  - `mealTypeId` para un alumno con comedor → `400` `NOT_ALLOWED` en `changes[0].mealTypeId`; de otro colegio o inexistente → `400` `NOT_FOUND`; `abc` → `400` `INVALID_FORMAT`.
  - Un `MEMBER` añade a un alumno sin comedor con «Normal» → `200`, el panel lo muestra con «Normal» y su ficha tiene ese tipo con `cafeteria: false`; un `ADMIN` asigna «Vegetariana» a otro alumno sin tipo → `200` y su ficha lo guarda.
  - La clase tiene una sola lista del día; el panel responde con `Cache-Control: no-store`.
- **Log:** ni `DINING_ATTENDANCE_SAVED`, ni `STUDENT_*`, ni `MEAL_TYPE_DEFAULT_CHANGED` contienen nombres de alumnos, nombres de tipos ni la relación alumno–tipo (0 coincidencias); `DINING_ATTENDANCE_SAVED` lleva `meal_types_changed` y `MEAL_TYPE_DEFAULT_CHANGED` el id del tipo y el del que dejó de serlo.

## Cleanup
- Backend parado y puerto 3011 libre (solo conexiones en `TIME_WAIT`); el 3000, del servidor de desarrollo, sigue escuchando.
- Los datos quedan en `calendarschool_test` hasta la próxima limpieza del E2E.

## Outcome
- Step 9 status: PASS
- Blocking issues: none
