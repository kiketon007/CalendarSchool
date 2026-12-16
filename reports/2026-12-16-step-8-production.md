# Step 8 Report - Despliegue y comprobación en producción (us-comedor-enlace-informe)

- Date: 2026-12-16
- Change: us-comedor-enlace-informe
- Agent: Claude Sonnet 5.5

## Despliegue
- PR #200 integrada en `main` (`0c0c42e`).
- Workflow CI del push: «Lint, tests y build», «E2E con Cypress» y «Desplegar en producción» en verde (el despliegue incluye el smoke test).

## Comprobación con peticiones HTTP (`https://app.calendarschools.es`)
Se hicieron con PowerShell (`Invoke-WebRequest`): `curl` de Git Bash falla en el handshake TLS desde esta máquina (error 35 con schannel), un problema local ajeno al despliegue.

| Caso | Resultado |
|---|---|
| `GET /api/health` | `200`, `{"status":"ok","database":"up"}` |
| `GET /comedor` (SPA) | `200`, con `Content-Security-Policy` |
| Bundle `/assets/index-WCEi16E1.js` | contiene «Recuentos y coste de {{name}}» y «Counts and cost of {{name}}» |
| `GET /api/dining/calendars/<uuid>/report` sin token | `401` |

## Comprobación con navegador real (persona usuaria)
Confirmado por la persona usuaria el 2026-12-16: como `ADMIN`, en `/comedor` con calendario vigente, «Recuentos y coste» aparece junto a «Ver calendario», lleva al informe y ambos botones se ven bien en escritorio y en el móvil.

## Outcome
- Despliegue y comprobaciones automáticas: PASS
- Comprobación en navegador: PASS (confirmada por la persona usuaria)
