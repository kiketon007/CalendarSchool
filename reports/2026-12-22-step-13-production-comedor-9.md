# Paso 13: producción de US-COMEDOR-9 (`us-comedor-9-pasar-lista-tipo-comida`)

- **13.1 (despliegue):** PR #223 integrada; el CI de `main` (lint y tests, E2E con Cypress y «Desplegar en producción») terminó en verde. No hay migración. `node scripts/smoke.mjs https://app.calendarschools.es` en `OK` (página, login y `/api/health`).
- **13.2 (comprobaciones del agente):**
  - `/comedor/asistencia/<id>` responde `200` con `Content-Security-Policy`.
  - El bundle `index-DE5fYTIB.js` contiene el chip del tipo de comida (`cs-meal-type-chip`).
  - `GET /api/dining/attendance/classes/{classId}/days/{date}` sin token: `401`.
- **Comprobado por la persona usuaria** en un navegador real: la lista de una clase muestra el chip del tipo de comida y ninguna marca de beca.
- **E2E completo en local:** no llegó a terminar (Claude Code lo detuvo por falta de memoria del equipo, sin fallos hasta ese punto); se ejecutó entero en la CI de la PR y en la de `main`.
- **Aviso del despliegue:** una pestaña abierta con el bundle anterior ve el panel como no disponible hasta recargar, porque la respuesta ya no lleva `scholarship`.
