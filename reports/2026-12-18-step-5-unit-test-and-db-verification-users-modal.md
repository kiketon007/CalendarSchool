# Paso 5: tests unitarios y verificación de la base de datos (us-users-modal)

Fecha: 2026-12-18. Rama: `feature/us-users-modal`.

## Línea base de la base de datos (antes de los tests)

| Base | Tablas con filas |
|---|---|
| `calendarschool` (desarrollo) | `_prisma_migrations` 25, `municipalities` 542 |
| `calendarschool_test`, esquema `public` | restos de ejecuciones E2E anteriores (`users` 6, `schools` 5, `schedule_entries` 42…), más `_prisma_migrations` 25 y `municipalities` 542 |
| `calendarschool_test`, esquemas `test_1` a `test_4` | `_prisma_migrations` 25 y `municipalities` 542 en cada uno |

## Resultado

- Tests tocados: `EditUserModal.test.tsx` (34 tests nuevos), `UsersPage.actions`, `UsersPage.defaultClass` y `UsersPage.passwordReset` (65 tests entre las cuatro suites de `UsersPage`), `locales.test.ts`.
- `npm test` completo (código de salida 0, sin errores «Unhandled»):
  - backend: 283 ficheros, 5512 tests; cobertura 99,4 % (mínimo 90 %);
  - frontend: 185 ficheros, 5786 tests; cobertura 97,14 % (mínimo 80 %);
  - infrastructure: 5 ficheros, 89 tests.
- `npm run lint` y `npm run typecheck --workspaces`: sin errores. `npm run build`: correcto. `npm run api:types:check -w frontend`: al día (no hay cambios de contrato).

## Verificación de la base de datos

Tras los tests, los recuentos por tabla de `calendarschool` y de todos los esquemas de `calendarschool_test` son idénticos a la línea base.

## Cambios cubiertos

- `components/EditUserModal.tsx` (nuevo) sustituye a `DefaultClassModal` (eliminado con su test).
- `pages/UsersPage.tsx`: la fila solo ofrece «Editar» y «Dar de baja»; el modal recibe el usuario de la lista y la página sustituye la fila con cada `200`.
- i18n: claves `users.edit.*`; retiradas `users.actions.makeAdmin`/`makeMember` y `users.defaultClass.action`/`actionFor`/`save`/`cancel`.
