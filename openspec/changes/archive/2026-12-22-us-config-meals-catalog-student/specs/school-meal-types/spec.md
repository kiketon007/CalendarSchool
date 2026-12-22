## MODIFIED Requirements

### Requirement: Consulta de los tipos de comida del colegio
`GET /api/meal-types` MUST devolver `200` con `{ success: true, data: { mealTypes: MealType[] } }`, donde cada `MealType` es `{ id, name, color, createdAt }` (`color` es una clave de la paleta `SubjectColor`: `blue`, `indigo`, `purple`, `pink`, `red`, `orange`, `yellow`, `green`, `teal`, `cyan`, `brown` o `gray`), solo con los tipos del colegio de la sesión (el colegio sale siempre del token) y ordenados alfabéticamente por `name` según las reglas del castellano: sin distinguir mayúsculas, con la «ñ» tras la «n» y las vocales con tilde junto a la suya. El orden MUST darlo el backend, no la intercalación de la base de datos, para que sea el mismo en todos los entornos; a igual nombre según esas reglas, desempata el `id`. Los dos roles (`ADMIN` y `MEMBER`) pueden consultarlos, porque los dos editan alumnos y eligen su tipo de comida (US-CONFIG-MEALS_c); dar de alta un tipo y cambiar su color siguen siendo solo del `ADMIN`. Una petición sin sesión válida MUST recibir `401`. Un colegio sin tipos MUST recibir una lista vacía.

#### Scenario: Listado ordenado
- **GIVEN** un `ADMIN` cuyo colegio tiene «Vegetariana», «halal» y «Sin gluten»
- **WHEN** pide `GET /api/meal-types`
- **THEN** recibe `200` con «halal», «Sin gluten» y «Vegetariana», en ese orden

#### Scenario: Cada tipo con su color
- **GIVEN** un colegio con «Halal» azul y «Vegetariana» índigo
- **WHEN** un `ADMIN` pide la lista
- **THEN** cada `MealType` lleva su `color` (`blue` y `indigo`)

#### Scenario: La «ñ» y las tildes
- **GIVEN** un colegio con «Ñoquis», «Normal» y «Árabe»
- **WHEN** un `ADMIN` pide la lista
- **THEN** el orden es «Árabe», «Normal» y «Ñoquis»

#### Scenario: Colegio sin tipos
- **WHEN** un `ADMIN` de un colegio sin tipos pide la lista
- **THEN** recibe `200` con `data.mealTypes` vacío (`[]`)

#### Scenario: Aislamiento por colegio
- **GIVEN** el colegio A tiene «Halal» y el colegio B tiene «Vegetariana»
- **WHEN** un `ADMIN` del colegio A pide la lista
- **THEN** solo recibe «Halal»

#### Scenario: Un miembro también los consulta
- **GIVEN** un colegio con «Halal» y «Vegetariana»
- **WHEN** un `MEMBER` del colegio pide `GET /api/meal-types`
- **THEN** recibe `200` con «Halal» y «Vegetariana», con su color, en el mismo orden que un `ADMIN`

#### Scenario: Sin sesión
- **WHEN** se pide `GET /api/meal-types` sin un access token válido
- **THEN** la respuesta es `401`

## REMOVED Requirements

### Requirement: Los tipos de comida no cambian la ficha del alumno
**Reason**: US-CONFIG-MEALS_c enlaza el catálogo con la ficha del alumno: «Tipo de comida» pasa a ser un desplegable con los tipos del colegio y la API de alumnos valida el tipo contra el catálogo.
**Migration**: Ver en `school-students` los requisitos «Tipo de comida del catálogo del colegio», «Tipo de comida del alumno en el formulario» y «Migración del tipo de comida en texto»; `foodType` se sustituye por `mealTypeId` en las peticiones y por `mealType` en las respuestas.
