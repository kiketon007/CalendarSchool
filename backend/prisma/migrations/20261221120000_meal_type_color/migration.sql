-- US-CONFIG-MEALS_b: color de cada tipo de comida, de la paleta de las asignaturas (enum "SubjectColor") y
-- único por colegio, así que un colegio tiene como mucho 12 tipos.
--
-- Escrita a mano en tres pasos porque `ADD COLUMN ... NOT NULL` falla con filas existentes: primero la
-- columna admite nulos, después se rellena y por último se exige y se hace única. Prisma aplica el fichero
-- entero en una transacción: si algún paso falla, la migración se cancela y la tabla queda como estaba.

-- 1. La columna, de momento con nulos.
ALTER TABLE "meal_types" ADD COLUMN "color" "SubjectColor";

-- 2. Un colegio con más de 12 tipos no cabe en la paleta: se detiene la migración indicando cuál es, para
--    resolverlo a mano antes de desplegar.
DO $$
DECLARE
  oversized_school UUID;
BEGIN
  SELECT "school_id" INTO oversized_school
  FROM "meal_types"
  GROUP BY "school_id"
  HAVING count(*) > 12
  LIMIT 1;

  IF oversized_school IS NOT NULL THEN
    RAISE EXCEPTION 'El colegio % tiene más de 12 tipos de comida: no caben en la paleta de colores', oversized_school;
  END IF;
END $$;

-- 3. Cada colegio recorre sus tipos por orden alfabético en castellano (la intercalación ICU «es»: sin
--    distinguir mayúsculas y con la «ñ» tras la «n»; a igual nombre, el id) y recibe los colores de la
--    paleta en el orden del enum, que es el de la aplicación. Es un relleno único: el administrador puede
--    cambiar después cualquiera de los colores.
UPDATE "meal_types" AS meal_type
SET "color" = (enum_range(NULL::"SubjectColor"))[ranked.position]
FROM (
  SELECT "id", row_number() OVER (PARTITION BY "school_id" ORDER BY "name" COLLATE "es-x-icu", "id") AS position
  FROM "meal_types"
) AS ranked
WHERE meal_type."id" = ranked."id";

-- 4. Ya no queda ninguna fila sin color.
ALTER TABLE "meal_types" ALTER COLUMN "color" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "meal_types_school_id_color_key" ON "meal_types"("school_id", "color");
