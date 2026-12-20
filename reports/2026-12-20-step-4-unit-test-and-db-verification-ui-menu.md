# Paso 4: tests unitarios y verificación de la base de datos (us-ui-menu)

Fecha: 2026-12-20. Rama: `feature/us-ui-menu`.

## Línea base de la base de datos (antes del `npm test` completo)

Recuentos exactos por tabla en `calendarschool` y en todos los esquemas de `calendarschool_test`:

| Base                                       | Tablas con filas                                                                                           |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `calendarschool` (desarrollo)              | `_prisma_migrations` 26, `municipalities` 542                                                              |
| `calendarschool_test`, esquema `public`    | restos de la última ejecución E2E (el E2E vacía las tablas al empezar y nunca al terminar), más las dos fijas |
| `calendarschool_test`, esquemas `test_<n>` | `_prisma_migrations` 26 y `municipalities` 542 en cada uno                                                 |

## Resultado

- Tests tocados (frontend): `AppShell` (menú de 8 enlaces con «Comedor» primero, sin «Inicio», `aria-current` en `/comedor` y sus subrutas, ninguno en `/onboarding`, única vuelta a la portada con la marca), `homeSections` (orden, destinos sin excepción, tonos por posición) y `OnboardingPage` (orden de las tarjetas); `locales` sigue en verde sin `shell.home`.
- `npm test` completo (código de salida 0, sin errores «Unhandled»):
  - backend: 289 ficheros, 5630 tests; cobertura 99,4 % de líneas (mínimo 90 %);
  - frontend: 190 ficheros, 5958 tests; cobertura 97,18 % (mínimo 80 %);
  - infrastructure: 5 ficheros, 89 tests.
- `npm run lint` (con `prettier --check`), `npm run typecheck --workspaces`, `npm run build` y `npm run api:types:check -w frontend`: sin errores.

## Verificación de la base de datos

Tras los tests, los recuentos por tabla de `calendarschool` y de todos los esquemas de `calendarschool_test` son idénticos a la línea base (`diff` sin diferencias). El cambio es solo de frontend: no hay migraciones ni código de backend.

## Incidencias

- La primera pasada de `lint` y `typecheck` falló en `cypress/e2e/onboarding.cy.ts` y `shell.cy.ts`, que aún leían `es.shell.home`; se adelantó su actualización (grupo 6) y las dos comprobaciones pasaron.

## Cambios cubiertos

- `components/navigation.ts`: «Comedor» primero, sin «Inicio» ni campo `end`; `AppShell` ya no lo pasa al `NavLink`.
- `pages/homeSections.ts`: «Comedor» primero, con los tonos en rotación por posición.
- Se borran `components/icons/HouseIcon.tsx` y la clave `shell.home` de `es.json` y `en.json`.
