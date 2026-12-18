# Paso 7: E2E con Cypress (us-users-modal)

Fecha: 2026-12-18. Rama: `feature/us-users-modal`.

## Specs adaptadas

- `users-management.cy.ts`: ascender a un `MEMBER` desde el modal «Editar»; el único administrador que se pasa a «Miembro» ve «El colegio debe tener al menos un administrador» **dentro del modal**, que sigue abierto con «Miembro» elegido; un administrador que se pasa a «Miembro» habiendo otro llega a `/onboarding` sin el enlace «Usuarios». La baja y la reactivación no cambian.
- `defaultClass.cy.ts`: la clase se asigna desde el modal «Editar» (cancelar no envía nada, guardar sí), la fila dice «1º Primaria · A» y la fila suspendida no ofrece «Editar».
- `password-reset.cy.ts`: el enlace se genera desde el modal, Escape no lo cierra y «Cancelar» está deshabilitado mientras se ve; tras copiarlo y pulsar «Hecho» se cierra el modal y el recorrido del miembro sigue igual; el enlace se revoca desde el modal.
- `csp.cy.ts`: el aviso del último administrador se comprueba dentro del modal (usaba el botón «Hacer miembro» de la fila).

## Resultado

- Las cuatro specs, en modo headless: 23 de 23 tests pasan (`users-management` 4, `defaultClass` 3, `password-reset` 5, `csp` 11).
- `npm run test:e2e` completo: 423 de 423 tests pasan, sin fallos.
- Puertos 3000, 3001 y 4173 libres al terminar.

## Base de datos de test

El E2E vacía las tablas al empezar cada ejecución y nunca al terminar (ver `CLAUDE.md`), así que el esquema `public` de `calendarschool_test` conserva los datos de la última ejecución, como ya los conservaba antes (la línea base ya tenía restos de ejecuciones anteriores). `calendarschool` (desarrollo) y los esquemas `test_1` a `test_4` no cambian: `_prisma_migrations` 25 y `municipalities` 542, sin más filas.
