## Why

El comedor es la tarea diaria más frecuente del colegio (pasar lista cada día), pero «Comedor» es la última opción del menú lateral y la última tarjeta de la portada, y el menú abre con «Inicio», que repite lo que ya hace la marca «CalendarSchool». US-UI-MENU (`docs/User_Stories_MVP.md`, épica «Administración y mejoras de navegación») pide poner «Comedor» primero y quitar «Inicio», dentro del módulo de comedor del PRD (§3, comedor: calendario mensual y asistencia diaria) y de su requisito de interfaz clara (§4).

## What Changes

- **Menú lateral («Espacio de trabajo»):** «Comedor» pasa a ser la primera opción y le siguen las demás en su orden actual (Cursos, Profesores, Alumnos, Calendarios, Asignaturas, Reglas y Horarios). Desaparece «Inicio» (`/onboarding`).
- **Portada (`/onboarding`):** la tarjeta «Comedor» pasa a ser la primera, seguida de Horarios, Cursos, Profesores, Alumnos, Calendarios, Asignaturas y Reglas; los tonos siguen rotando por posición.
- **Vuelta a la portada:** solo con la marca «CalendarSchool» de la barra lateral (y al iniciar sesión, como hoy). La marca sigue sin `aria-current`: en `/onboarding` ningún enlace del menú está activo.
- **Enlace activo:** «Comedor» activo en `/comedor` y en sus subrutas (`/comedor/asistencia/:classId`, `/comedor/calendarios/:id`), como el resto de secciones.
- **Sin cambios:** grupo «Administración» (Usuarios y Configuración, solo `ADMIN`), comportamiento del panel móvil (por debajo de 992 px se cierra al elegir un enlace), rutas y guardas.
- **Limpieza:** se retiran la clave i18n `shell.home`, el campo `end` de los enlaces del menú y el icono `HouseIcon`, que dejan de usarse.

Fuera de alcance: reordenar otras secciones, cambiar el destino de la marca o tras el login, dar a la marca estado activo, cambios de API, de modelo de datos o de backend.

## Capabilities

### New Capabilities

_Ninguna._

### Modified Capabilities

- `app-shell`: el «Espacio de trabajo» empieza por «Comedor» y no tiene «Inicio»; en `/onboarding` ningún enlace lleva `aria-current`.
- `welcome-screen`: la marca es la única vuelta a la portada desde la barra lateral; las tarjetas empiezan por «Comedor»; sus destinos coinciden con los del «Espacio de trabajo» sin excepción.

## Impact

- **Frontend:** `components/navigation.ts`, `components/AppShell.tsx` (deja de pasar `end`), `components/icons/HouseIcon.tsx` (se borra), `pages/homeSections.ts`, `i18n/es.json` y `en.json`, y sus tests (`AppShell.test.tsx`, `homeSections.test.ts`) y E2E (`shell.cy.ts`, `onboarding.cy.ts`).
- **Documentación:** `frontend/CLAUDE.md` (US-UI-SHELL y US-UI-HOME) y el texto de US-UI-SHELL y US-UI-HOME en `docs/User_Stories_MVP.md`.
- **Backend, infraestructura, `docs/api-spec.yml` y modelo de datos:** sin cambios.
