## Context

El menú lateral (`components/AppShell.tsx`) pinta «Espacio de trabajo» desde `WORKSPACE_LINKS` (`components/navigation.ts`), que hoy empieza por «Inicio» (`/onboarding`, clave `shell.home`, icono `HouseIcon`, con `end: true` para que solo esté activo en su ruta exacta) y acaba en «Comedor». La portada (`pages/OnboardingPage.tsx`) pinta sus tarjetas desde `HOME_SECTIONS` (`pages/homeSections.ts`), con «Horarios» primero y «Comedor» último, y `homeSections.test.ts` ata las dos listas (mismos destinos salvo `/onboarding`, mismo nombre y mismo icono). US-UI-MENU pide «Comedor» primero en las dos y quitar «Inicio». Es un cambio solo de frontend, de la capa de presentación; no toca backend, API ni modelo de datos.

## Goals / Non-Goals

**Goals:**
- «Comedor» primero en el menú lateral y en la portada, el resto en su orden actual.
- Menú sin «Inicio»; la marca sigue siendo la vuelta a `/onboarding`.
- Las dos listas siguen atadas por tests, ahora sin excepción.
- Retirar lo que queda sin uso (`shell.home`, `end`, `HouseIcon`).

**Non-Goals:**
- Unificar el orden del menú y el de la portada (siguen distintos: la portada pone «Horarios» segundo).
- Dar estado activo a la marca o cambiar su destino o el del login.
- Tocar «Administración», el panel móvil, las rutas o las guardas.

## Decisions

1. **Quitar `end` de `NavItem` y de `AppShell`.** Solo lo usaba «Inicio». Sin él, cada `NavLink` usa el comportamiento por defecto de React Router (activo en la ruta y sus subrutas), que es justo lo que piden «Comedor» en `/comedor/asistencia/:classId` y el resto. Alternativa descartada: dejar el campo opcional «por si acaso»; sería código muerto.
2. **En `/onboarding` ningún enlace activo.** La marca nunca lleva `aria-current` (spec de `app-shell`); con eso basta. No se añade un estado activo a la marca porque cambiaría la semántica del enlace de marca y no lo pide la historia.
3. **Tonos por posición.** `HOME_SECTIONS` mantiene la rotación lavanda, melocotón, menta, amarillo en el orden de la lista: «Comedor» pasa a lavanda y «Horarios» a melocotón. Alternativa descartada: que cada sección conserve su tono (Comedor amarillo primero), que rompe el ritmo de la rejilla y el test «rotates the four tones».
4. **Borrar `components/icons/HouseIcon.tsx`.** Nada más lo importa. Los iconos son SVG de Lucide en línea; quitar uno no cambia la licencia (`LUCIDE-LICENSE.txt` cubre el conjunto).
5. **Borrar `shell.home` de `es.json` y `en.json`.** Solo la usan el menú y los tests; el test de locales sigue exigiendo las mismas claves en los dos idiomas.
6. **Test de las dos listas sin excepción.** `homeSections.test.ts` deja de filtrar `/onboarding` y compara los destinos, nombres e iconos de `HOME_SECTIONS` con todos los de `WORKSPACE_LINKS`; falla si una sección falta en un lado o diverge.
7. **E2E.** `shell.cy.ts` comprueba la lista de 8 enlaces con «Comedor» primero (escritorio y panel móvil); `onboarding.cy.ts` vuelve a la portada con la marca en lugar de con «Inicio» y comprueba que en `/onboarding` nada lleva `aria-current`.

Seguridad y rendimiento: sin impacto. El menú sigue leyendo el rol de la sesión solo para pintar «Administración»; la autorización la deciden `RequireRole` y el backend.

## Risks / Trade-offs

- [Quien usaba «Inicio» deja de verlo] → La marca lleva a la portada desde cualquier página y el login sigue llevando a `/onboarding`; criterio 3 de la historia.
- [Otros E2E que naveguen con «Inicio»] → La búsqueda solo encuentra `shell.cy.ts` y `onboarding.cy.ts` (las demás coincidencias de «Inicio» son campos de hora de calendarios); se ejecuta la suite completa antes de integrar.
- [Conflicto con la documentación que cita «Inicio» y «Horarios primero»] → Se actualizan `frontend/CLAUDE.md` y el texto de US-UI-SHELL y US-UI-HOME en `docs/User_Stories_MVP.md` dentro del mismo cambio.
