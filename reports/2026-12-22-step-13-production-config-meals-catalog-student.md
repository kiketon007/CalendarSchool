# Paso 13: producción de US-CONFIG-MEALS_c (`us-config-meals-catalog-student`)

- **13.1 (consulta previa, solo lectura, hecha por la persona usuaria):** 7 alumnos con `food_type`, 6 se enlazan con el catálogo de su colegio y ninguno superaba los 5000 caracteres de observaciones, así que la migración no se cancelaba.
- **13.2 (despliegue):** PR #221 integrada; el CI de `main` (lint y tests, E2E con Cypress y «Desplegar en producción») terminó en verde, con la migración `20261222120000_student_meal_type`. `node scripts/smoke.mjs https://app.calendarschools.es` en `OK` (página, login y `/api/health`).
- **13.3 (comprobaciones):**
  - `/alumnos/nuevo` responde `200` con `Content-Security-Policy`.
  - El bundle `index-BGHtSFjy.js` contiene `mealTypeId` y «Sin tipo de comida».
  - `GET /api/meal-types` y `POST /api/students` sin token: `401`.
  - Pendiente de la persona usuaria: elegir un tipo en la ficha de un alumno con un navegador real y verlo al volver.
