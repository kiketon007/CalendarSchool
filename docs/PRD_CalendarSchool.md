# PRD — CalendarSchool MVP

> **Producto**: CalendarSchool
> **Versión del documento**: 1.0 · Julio 2026
> **Estado**: aprobado para MVP
> **Owner de producto**: equipo CalendarSchool
> **Audiencia de este documento**: equipo de ingeniería (backend, frontend), QA, y cualquier agente de IA que vaya a decomponer este PRD en backlog.

---

## 1. Resumen ejecutivo

CalendarSchool es una aplicación integral para la gestión y optimización de tareas rutinarias de administración escolar, especializada en la normativa y organización de centros educativos de la Comunidad Valenciana.

**Funcionalidades principales:**
- **Generación automática de horarios semanales** coherentes para alumnado y profesorado, respetando todas las restricciones pedagógicas, legales y de disponibilidad del personal.
- **Gestión del comedor**: calendario del comedor del curso con sus días sin comedor y su precio, asistencia diaria por clase y recuentos con el coste del servicio.

### Qué incluye el MVP

**Autenticación y permisos:**
- Registro del colegio (nombre y municipio) con su primer usuario administrador, e inicio de sesión con email y contraseña.
- Varios usuarios por colegio, con rol de administrador o de miembro, que se incorporan mediante un enlace de invitación que genera un administrador.
- Restablecimiento de la contraseña mediante un enlace que genera un administrador.
- Gestión de sesiones mediante tokens de acceso.

**Gestión de datos maestros:**
- CRUD completo de profesores: datos personales, condición de tutor, especialidades.
- CRUD completo de alumnos: datos personales, curso asignado, inscripción a comedor y estado de beca.
- CRUD completo de cursos: nombre, nivel educativo, clases asociadas (A, B, C, etc.).

**Búsqueda y filtrado:**
- Filtrado de profesores por nombre o apellido.
- Filtrado de alumnos por nombre, apellido o curso.

**Generación de horarios:**
- CRUD completo de restricciones para la creación de horarios (disponibilidades, coordinaciones, especialidades).
- Interfaz para parametrizar restricciones específicas de cada colegio al inicio del curso.
- Algoritmo que genera horarios semanales respetando:
  - Estructura horaria definida (sesiones de 45 minutos, periodos de patio).
  - Incompatibilidades pedagógicas (no duplicidad de asignatura en un mismo día para un grupo).
  - Ubicación simultánea unitaria (un docente no puede estar en dos aulas a la vez).
  - Cargas horarias semanales por asignatura y grupo.
  - Disponibilidades del especialista (días/horas laborales).
  - Descansos obligatorios y coordinaciones del profesorado.
- Exportación de horarios en Markdown y en HTML (el HTML se abre en el navegador como una tabla con formato).

**Gestión de comedor:**
- Calendario del comedor del curso escolar (días sin comedor y precio por persona y día).
- Lista de asistencia diaria por clase.
- Recuentos y coste por clase, curso y periodo.

### Qué NO incluye el MVP (out of scope explícito)

- Funcionalidades no listadas explícitamente en este documento.
- Aplicación móvil nativa (la interfaz web es responsive y funciona en dispositivos móviles).
- Sincronización bidireccional con sistemas externos (LMS, plataformas de comunicación).
- Generación de reportes avanzados (estadísticas, análisis).
- Reserva o gestión de espacios (aulas, laboratorios).

---

## 2. Usuario objetivo

**Perfil primario**: Personal de gestión educativa, jefatura de estudios y administración escolar de centros de Educación Infantil y Primaria en la Comunidad Valenciana.

**Responsabilidades principales:**
- Crear y mantener actualizada la estructura del centro (profesores, alumnos, cursos).
- Definir restricciones y parámetros pedagógicos y laborales.
- Generar y revisar horarios semanales coherentes.
- Registrar la asistencia de alumnos al servicio de comedor.

**Contexto:**
- Familiaridad con normativa educativa valenciana.
- Necesidad de eficiencia: reducir el tiempo manual de generación de horarios (tarea actualmente tediosa).
- Preocupación por cumplimiento de restricciones laborales y pedagógicas.

---

## 3. Requisitos funcionales

### 3.1 — Autenticación y gestión de cuenta

CalendarSchool requiere que cada usuario tenga una cuenta propia y acceso basado en permiso. Los datos del colegio nunca son visibles para usuarios no autorizados.

- Un visitante puede **crear una cuenta** con email y contraseña, indicando el **nombre de su colegio** y su **municipio**, que se elige de la lista oficial de municipios de la Comunitat Valenciana. La contraseña debe tener al menos 8 caracteres.
- El registro da de alta el colegio y el usuario queda como su **administrador**. Los datos de cada colegio están aislados de los de otros colegios.
- Un colegio es único por su nombre y su municipio: si ya está registrado, el sistema lo indica y el visitante debe pedir una invitación a un administrador de ese colegio.
- Si el email ya está registrado, el sistema lo indica y ofrece ir al inicio de sesión. Un email pertenece a un único usuario y, por tanto, a un único colegio.
- Un colegio puede tener **varios usuarios**, con uno de dos roles:
  - **Administrador**: gestiona los usuarios del colegio y tiene acceso completo.
  - **Miembro**: gestiona los datos del colegio (profesores, alumnos y cursos) y pasa lista en el comedor (ve el total de asistentes del día, pero no configura el calendario del comedor ni ve informes ni precios), ve las asignaturas, su carga horaria y las restricciones, y visualiza y exporta los horarios, pero no gestiona usuarios, no configura el calendario base, las asignaturas, la carga horaria ni las restricciones y no genera ni oficializa horarios.
- Un administrador puede **invitar** a un usuario eligiendo su rol. El sistema genera un **enlace de invitación** que se muestra una sola vez, para que el administrador lo copie y lo envíe por su cuenta (mensajería, su propio correo). El enlace es de un solo uso, caduca a las 72 horas y se puede revocar. El invitado lo abre e indica su nombre, apellidos, email y contraseña.
- Un administrador puede ver los usuarios del colegio, cambiar su rol y darlos de baja. Un colegio no puede quedarse sin ningún administrador activo.
- Un administrador puede generar un **enlace de restablecimiento de contraseña** para un usuario del colegio, con las mismas condiciones que el de invitación.
- Un usuario registrado puede **iniciar sesión** con su email y contraseña.
- Un usuario autenticado puede **cerrar sesión**.
- Tras el registro exitoso, el usuario llega a una pantalla de bienvenida (onboarding mínimo) que indica con qué funcionalidad quieres trabajar: gestión de horarios, gestión de comedor, o ambas.
- La sesión se mantiene mediante tokens de acceso. El MVP no envía correos electrónicos: no hay verificación de email por enlace ni recuperación de contraseña por correo.

### 3.2 — Gestión de profesores (CRUD)

Los profesores son la unidad central de la generación de horarios.

- Un usuario puede **crear un profesor** indicando:
  - Nombre y apellido (obligatorio).
  - Email de contacto (opcional).
  - Número de identidad o ID interno (opcional).
  - **Cargo** (opcional): director o jefe de estudios. Es un dato informativo del profesor y no concede permisos en la aplicación.
  - **Es tutor**: sí/no (boolean). Si es tutor, se asigna a un curso.
  - **Especialidades**: una lista de áreas que imparte (e.g., Inglés, Educación Física, Religión, Música, etc.).
  - **Restricciones de disponibilidad**: días y horas en los que está disponible, reducciones por coordinación, etc.
- **Máximo de horas lectivas:** un profesor no puede tener más de **23 horas lectivas** (dando clase) a la semana. Su carga se mide en tiempo, no en número de sesiones: es la suma de la duración de cada sesión que imparte, según el calendario del curso en el que la imparte (un profesor puede dar clase en cursos con calendarios distintos, con sesiones de distinta duración).
- Un usuario puede **ver el listado completo** de profesores del colegio.
- Un usuario puede **editar** cualquier campo de un profesor existente.
- Un usuario puede **borrar** un profesor (con confirmación).
- Un usuario puede **filtrar profesores** por nombre o apellido (búsqueda fuzzy).

### 3.3 — Gestión de alumnos (CRUD)

Los alumnos se organizan por cursos y pueden estar inscritos al servicio de comedor.

- Un usuario puede **crear un alumno** indicando:
  - Nombre y apellido (obligatorio).
  - Número de identidad o ID interno (opcional).
  - **Curso**: asignación a un curso específico (obligatorio).
  - **Inscrito a comedor**: sí/no (boolean).
  - **Con beca de comedor**: sí/no (boolean, solo relevante si está inscrito).
- Un usuario puede **ver el listado completo** de alumnos o filtrado por curso.
- Un usuario puede **editar** cualquier campo de un alumno existente.
- Un usuario puede **borrar** un alumno (con confirmación).
- Un usuario puede **filtrar alumnos** por nombre, apellido o curso (búsqueda fuzzy en nombres).

### 3.4 — Gestión de cursos (CRUD)

Los cursos agrupan alumnos y definen la estructura del centro.

- Un usuario puede **crear un curso** indicando:
  - **Nombre del nivel**: e.g., "Infantil 3 años", "1º Primaria", etc. (obligatorio).
  - **Clases/grupos**: A, B, C, etc. Cada clase es un grupo de alumnos separado (obligatorio, al menos una).
  - **Tutor asignado**: el docente responsable de cada clase (opcional; una clase puede quedar «Sin tutor» y se le asigna cuando existan profesores).
- Un usuario puede **ver el listado completo** de cursos y sus clases asociadas.
- Un usuario puede **editar** nombre, clases y tutores.
- Un usuario puede **borrar** un curso (solo si no tiene alumnos asignados).

### 3.5 — Gestión de restricciones para horarios (CRUD)

Las restricciones parametrizan cómo genera el algoritmo los horarios respetando la normativa educativa.

> **Nota (2026-10-29, exploración de US19):** la carga horaria por asignatura y curso es parte de la asignatura (`subject_courses`) y se ajusta también por curso (US19); las restricciones propias son reglas de reparto de una asignatura en un curso (máximo al día, bloques, franjas prohibidas y franjas preferidas, US19_b–US19_d) y solo las gestiona el administrador. La disponibilidad de los especialistas y las coordinaciones son del profesor (US-PROF-AVAIL), y los descansos, los recreos del calendario base.

- Un administrador puede **crear una restricción**, especificando:
  - **Tipo**: carga horaria por asignatura/grupo, disponibilidad de especialista, descanso obligatorio, coordinación, etc.
  - **Parámetros específicos**: según el tipo (e.g., "Inglés en 1º Primaria: 3 sesiones semanales").
  - **Curso/grupo afectado**: a qué clase aplica.
  - **Profesor afectado**: si aplica a un docente específico.
- Cualquier usuario del colegio puede **ver el listado completo** de restricciones.
- Un administrador puede **editar** restricciones existentes.
- Un administrador puede **borrar** restricciones.
- Las restricciones reflejan completamente la estructura de la Comunidad Valenciana:
  - Horarios diferenciados para Infantil y Primaria.
  - Cargas horarias por asignatura según cursos.
  - Disponibilidades de especialistas (ej., Religión solo ciertos días/horas).
  - Descansos obligatorios (2h 15 min/semana = 2 sesiones + 1 patio).
  - Coordinaciones (1 sesión libre por coordinador de ciclo/TIC/Erasmus+).

### 3.6 — Generación de horarios

El corazón funcional de FlowSchool. Genera automáticamente horarios semanales respetando todas las restricciones.

- La generación y la oficialización de horarios están reservadas a los **administradores**; los **miembros** visualizan y exportan los horarios (ver §3.1).
- Un administrador puede **iniciar la generación de horarios** seleccionando:
  - **Semana objetivo**: para validar la estructura horaria.
  - **Grupo/curso**: puede generar para un curso específico o para toda la escuela.
- El sistema ejecuta un **algoritmo de generación** que:
  - Crea una matriz semanal (lunes a viernes, sesiones definidas) para cada grupo.
  - Asigna asignaturas respetando cargas horarias.
  - Asigna profesores respetando:
    - Incompatibilidad de duplicidad (no dos sesiones de la misma materia en un día).
    - Ubicación unitaria (no solapamientos de docentes).
    - Especialidades (especialista correcto para cada área).
    - Disponibilidades (ej., Religión no en ciertos horarios).
  - Respeta descansos obligatorios y coordinaciones.
  - Detecta y reporta conflictos irresolubles.
- El usuario ve **resultados en tiempo real**:
  - Tabla con el horario de cada grupo.
  - Horarios individuales de cada especialista (para auditar solapamientos).
  - Lista de conflictos sin resolver (si los hay).
- El administrador puede **regenerar** si los resultados no son satisfactorios (ej., ajustando restricciones).
- El administrador puede **guardar/validar** un horario como "oficial" para el curso.
- Cualquier usuario del colegio puede **exportar** horarios en Markdown o en HTML, por clase o por profesor: uno solo o todos en el mismo documento.

### 3.7 — Gestión del comedor (calendario, asistencia diaria y coste)

Sustituye a la versión anterior (cuadrante mensual por curso). El detalle de cada historia está en `User_Stories_MVP.md`, módulo «Gestión del comedor» (US-COMEDOR-1, 2 y 3). El módulo se llama `dining` en el código y «Comedor» en la interfaz (`/comedor`).

- **Calendario del comedor (US-COMEDOR-1):** el administrador define el calendario vigente del colegio (periodo de hasta 12 meses, uno vigente a la vez; los anteriores se archivan a mano y quedan en solo lectura), marca los días laborables sin comedor (los fines de semana nunca hay comedor) y fija el precio por persona y día. El precio de un día pasado nunca cambia: un cambio se aplica desde el día siguiente. «Hoy» es siempre la fecha de Madrid.
- **Pasar lista (US-COMEDOR-2):** quien pasa lista (administrador o miembro) marca por clase y día qué alumnos con comedor han comido y puede añadir a mano alumnos sin comedor, que cuentan ese día sin cambiar su ficha. Un miembro solo pasa lista del día en curso; un administrador también corrige o crea la de un día pasado. Dar de baja a un alumno del comedor conserva su beca y su tipo de comida y las asistencias ya registradas. Las reglas del calendario que dependen de las listas (no marcar sin comedor un día con lista, no acortar el periodo por debajo de una lista y confirmar al archivar los días de comedor sin lista) las aplica el propio calendario.
- **Recuentos e informe de coste (US-COMEDOR-3):** el administrador ve los recuentos de asistentes y el coste registrado por día, por mes y de todo el calendario (también de los archivados), por clase, y los exporta en HTML para imprimir en A4. El coste usa el precio grabado de cada día; los días pasados sin lista no suman y se avisan, y un día sin la lista de alguna clase se marca incompleto. El miembro solo ve el total de asistentes de hoy. Cada lista guarda el nombre de la clase y del curso del día en que se pasó, para que el informe no cambie al renombrar o borrar.
- No hay filtros por alumno ni informe por alumno de momento.

---

## 4. Requisitos no funcionales

- **Privacidad**: los datos del colegio (estructura, horarios, información de alumnos) se almacenan de forma segura. Solo usuarios autenticados del colegio tienen acceso.
- **Integridad de datos**: las restricciones y cargas horarias nunca se pierden; la generación de horarios es reproducible si se usan las mismas restricciones.
- **Rendimiento**: la generación de horarios para un colegio mediano (30+ grupos) debe completarse en menos de 60 segundos mediante el solver principal (CSP). Si el CSP agota ese tiempo sin solución, se ejecuta un algoritmo de respaldo (Backtracking, hasta 120 segundos) cuyo tiempo queda fuera de este límite.
- **Responsive**: la interfaz funciona en navegadores de escritorio y móvil. Los formularios y tablas son usables en pantallas pequeñas.
- **Errores claros**: cualquier error (validación, conflicto en horarios, restricción incompatible) se muestra al usuario en lenguaje claro, no como un error técnico.
- **Observabilidad**: las operaciones de generación de horarios se registran (logs) para poder diagnosticar fallos y auditar cambios.
- **Accesibilidad**: la interfaz cumple con estándares WCAG 2.1 Nivel AA (colores contrastados, navegación por teclado, etiquetas descriptivas).

---


## 5. Criterios de éxito del MVP

El MVP se considera exitoso si, tras 2-3 semanas con un colegio piloto:

- Un usuario puede completar el flujo entero — registrarse, definir la estructura del colegio (profesores, alumnos, cursos, restricciones), generar un horario coherente y registrar asistencia al comedor — sin ayuda técnica externa.
- La generación de horarios produce un resultado sin conflictos irresolubles para un colegio mediano (30+ grupos, 20+ profesores).
- El 95% de las restricciones pedagógicas y laborales especificadas se respetan en el horario generado.
- La interfaz es usable en navegadores de escritorio (Chrome, Firefox, Safari) sin errores de consola.

---

## 6. Riesgos conocidos

- **Complejidad del algoritmo de horarios es el mayor riesgo técnico del MVP.** La combinación de restricciones pedagógicas, disponibilidades, especialidades y descansos crea un problema NP-hard. El algoritmo puede ser incapaz de encontrar una solución para ciertos conjuntos de restricciones contradictorias. Se recomienda un spike técnico para validar feasibilidad antes de comprometer cronogramas agresivos.
- **Especialistas con restricciones críticas** (e.g., Religión solo lunes, martes y viernes por la mañana) pueden ser cuellos de botella. El algoritmo debe reportar claramente qué restricción causa conflictos irresolubles.
- **Validación de cargas horarias**: algunos cursos pueden exceder o no alcanzar el total de sesiones semanales esperadas debido a la rigidez de la estructura. La validación post-generación debe ser exhaustiva.
- **Exportación y legibilidad**: los horarios exportados deben ser legibles. Las tablas Markdown deben escapar los caracteres especiales y los saltos de línea.

---

## 7. Glosario

- **Profesor/Docente**: empleado del colegio que imparte asignaturas. Puede ser tutor de un curso o especialista y, además, tener un cargo.
- **Cargo**: función directiva de un profesor (director o jefe de estudios). Es un dato del profesor, no un permiso en la aplicación.
- **Usuario**: persona con cuenta en CalendarSchool, que pertenece a un único colegio. No tiene por qué ser un profesor registrado en la aplicación.
- **Administrador**: rol de usuario con acceso completo, incluida la gestión de usuarios, el calendario base y la generación y oficialización de horarios.
- **Miembro**: rol de usuario que gestiona los datos del colegio y visualiza y exporta los horarios, sin las funciones reservadas al administrador.
- **Enlace de invitación / de restablecimiento**: enlace de un solo uso, con caducidad de 72 horas, que genera un administrador para incorporar un usuario o para que un usuario defina una nueva contraseña.
- **Municipio**: municipio de la Comunitat Valenciana donde está el colegio, elegido de la lista oficial (código INE).
- **Tutor**: profesor responsable de un grupo/clase específico.
- **Especialista**: profesor que imparte una asignatura específica (e.g., Inglés, E.F.) a varios grupos.
- **Alumno**: estudiante inscrito en un curso.
- **Curso**: nivel educativo (e.g., "1º Primaria"). Cada curso puede tener múltiples clases (A, B, C).
- **Clase/Grupo**: subgrupo de alumnos de un curso (e.g., "1º Primaria A").
- **Asignatura/Área**: materia que se imparte (Matemáticas, Inglés, Música, etc.).
- **Sesión**: bloque de tiempo de 45 minutos.
- **Patio/Descanso**: período de recreo incluido en el horario lectivo, atendido por docente.
- **Restricción**: parámetro que define cómo se deben respetar reglas pedagógicas, laborales o de disponibilidad (e.g., "Inglés 3 sesiones/semana en 1º").
- **Horario**: matriz semanal (lunes-viernes, sesiones) asignando asignaturas y profesores a grupos.
- **Calendario base**: estructura de la jornada semanal (un nombre y la lista ordenada de sesiones y recreos, con su hora de inicio y de fin, iguales de lunes a viernes) sobre la que se generan los horarios. Un colegio puede tener varios (por ejemplo, Infantil y Primaria) y cada curso sigue como máximo uno. No lleva fechas: el curso escolar y el calendario de días lectivos no forman parte del MVP.
- **Incompatibilidad de duplicidad**: regla que prohíbe dos sesiones de la misma asignatura en un mismo día para un grupo.
- **Ubicación unitaria**: regla que prohíbe un docente en dos aulas simultáneamente.
- **Coherencia Alumnado-Especialista**: alineación exacta entre el horario de un grupo y el del especialista que lo atiende.
- **Solapamiento**: conflicto donde un docente debería estar en dos lugares o un grupo en dos aulas.
- **Colegio piloto**: institución educativa seleccionada para validación del MVP.
- **Comedor**: servicio de comida en el colegio. Alumnos pueden estar inscritos y recibir beca.
- **Calendario del comedor**: el curso escolar del servicio de comedor (periodo, días sin comedor y precio). No es el calendario base, que es la jornada semanal de un curso.
- **Asistencia al comedor**: registro diario de si un alumno comió o no en el colegio.
