# Step 14 Report - Producción (us-comedor-informes)

Fecha: 2026-12-16.

## Despliegue (14.1)

- La PR #195 integrada dejó el CI de `main` en rojo: el test de integración `adds up 40 classes and 180 days of lists in less than one second` superó el timeout de 5 s de Vitest. Lo que tarda es la siembra de 180.000 filas, no la consulta medida (0,016 s en local).
- La PR #196 amplía el timeout de ese test a 60 s (el límite de 1 s de la consulta no cambia). Con ella, el CI de `main` (run 49773848986) pasó: E2E, «Lint, tests y build» y «Desplegar en producción».
- El despliegue aplicó `20261216081230_add_dining_list_names` («All migrations have been successfully applied») y ejecutó el smoke test sin errores.

## Comprobaciones con curl (14.2)

Contra `https://app.calendarschools.es`:

| Caso | Resultado |
|---|---|
| `GET /comedor/calendarios/<uuid>/informe` | `200`, `text/html`, con `Content-Security-Policy` y `nosniff` |
| Bundle `/assets/index-Ig25Aq6t.js` | contiene «Recuentos y coste», «Exportar a HTML» y «coste registrado» |
| `GET /api/dining/calendars/<uuid>/report` sin token | `401` |
| `GET /api/dining/today` sin token | `401` |

## Prueba en navegador real (14.2)

La persona usuaria lo probó en escritorio y en móvil: informe de día, mes y calendario y exportación a HTML como `ADMIN`, y total de hoy como `MEMBER`. Todo correcto.

## Notes

- En Windows, `curl` necesita `--ssl-no-revoke` para este dominio (falla la comprobación de revocación del certificado, error 35); no es un fallo del servidor.
- Lección: un test con siembra pesada necesita su propio timeout; el CI es más lento que el equipo local.
