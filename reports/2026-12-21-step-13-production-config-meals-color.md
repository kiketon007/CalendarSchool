# Paso 13: producción (us-config-meals-color)

Fecha: 2026-12-21. PR #219 integrada a las 19:17 UTC; la ejecución `CI` de `main` (50878789944) pasó sus tres jobs, incluido «Desplegar en producción» (3 min).

## Comprobaciones

- **13.1 (límite de 12 tipos):** no se consultó la base de producción antes de integrar. La migración `20261221120000_meal_type_color` se aplicó sin error; su bloque `DO` cancela la transacción si un colegio supera 12 tipos, así que el éxito del despliegue implica que ninguno lo hacía.
- **13.2 (despliegue):** desplegado con la migración y `node scripts/smoke.mjs https://app.calendarschools.es` en `OK` (página, login y `/api/health`).
- **13.3 (producción):**
  - `GET /configuracion` responde `200` (SPA).
  - El bundle `assets/index-B-jeHxL7.js` contiene los textos del cambio.
  - `PATCH /api/meal-types/{id}` sin token responde `401 INVALID_SESSION`.
  - Pendiente de la persona usuaria: ver los colores y cambiar uno en un navegador real.
