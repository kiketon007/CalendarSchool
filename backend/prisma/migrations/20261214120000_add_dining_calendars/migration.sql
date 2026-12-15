-- CreateTable
CREATE TABLE "dining_calendars" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "normalized_name" VARCHAR(50) NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "archived_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "dining_calendars_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dining_closed_days" (
    "calendar_id" UUID NOT NULL,
    "date" DATE NOT NULL,

    CONSTRAINT "dining_closed_days_pkey" PRIMARY KEY ("calendar_id","date")
);

-- CreateTable
CREATE TABLE "dining_prices" (
    "calendar_id" UUID NOT NULL,
    "effective_from" DATE NOT NULL,
    "price_cents" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dining_prices_pkey" PRIMARY KEY ("calendar_id","effective_from")
);

-- CreateIndex
CREATE UNIQUE INDEX "dining_calendars_school_id_normalized_name_key" ON "dining_calendars"("school_id", "normalized_name");

-- AddForeignKey
ALTER TABLE "dining_calendars" ADD CONSTRAINT "dining_calendars_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dining_closed_days" ADD CONSTRAINT "dining_closed_days_calendar_id_fkey" FOREIGN KEY ("calendar_id") REFERENCES "dining_calendars"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dining_prices" ADD CONSTRAINT "dining_prices_calendar_id_fkey" FOREIGN KEY ("calendar_id") REFERENCES "dining_calendars"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Escritos a mano: Prisma no los modela.

-- Un colegio solo puede tener un calendario del comedor vigente (sin archivar).
CREATE UNIQUE INDEX "dining_calendars_active_school_key" ON "dining_calendars"("school_id")
    WHERE "archived_at" IS NULL;

-- El periodo no termina antes de empezar.
ALTER TABLE "dining_calendars" ADD CONSTRAINT "dining_calendars_period_check"
    CHECK ("end_date" >= "start_date");

-- Los sábados y domingos nunca se guardan: siempre son días sin comedor (ISODOW 6 y 7).
ALTER TABLE "dining_closed_days" ADD CONSTRAINT "dining_closed_days_weekday_check"
    CHECK (EXTRACT(ISODOW FROM "date") < 6);

-- Precio por persona y día: de 0,00 a 99,99 euros, en céntimos.
ALTER TABLE "dining_prices" ADD CONSTRAINT "dining_prices_price_cents_check"
    CHECK ("price_cents" BETWEEN 0 AND 9999);
