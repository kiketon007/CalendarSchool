-- CreateTable
CREATE TABLE "dining_attendance_lists" (
    "id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "calendar_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "created_by" UUID NOT NULL,
    "updated_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dining_attendance_lists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dining_attendances" (
    "list_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "attended" BOOLEAN NOT NULL,
    "added" BOOLEAN NOT NULL DEFAULT false,
    "updated_by" UUID NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dining_attendances_pkey" PRIMARY KEY ("list_id","student_id")
);

-- CreateIndex
CREATE INDEX "dining_attendance_lists_calendar_id_date_idx" ON "dining_attendance_lists"("calendar_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "dining_attendance_lists_school_id_class_id_date_key" ON "dining_attendance_lists"("school_id", "class_id", "date");

-- AddForeignKey
ALTER TABLE "dining_attendance_lists" ADD CONSTRAINT "dining_attendance_lists_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dining_attendance_lists" ADD CONSTRAINT "dining_attendance_lists_calendar_id_fkey" FOREIGN KEY ("calendar_id") REFERENCES "dining_calendars"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dining_attendance_lists" ADD CONSTRAINT "dining_attendance_lists_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dining_attendance_lists" ADD CONSTRAINT "dining_attendance_lists_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dining_attendances" ADD CONSTRAINT "dining_attendances_list_id_fkey" FOREIGN KEY ("list_id") REFERENCES "dining_attendance_lists"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dining_attendances" ADD CONSTRAINT "dining_attendances_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Escritos a mano: Prisma no los modela.

-- Una lista solo existe en un día laborable (ISODOW 1 a 5).
ALTER TABLE "dining_attendance_lists" ADD CONSTRAINT "dining_attendance_lists_weekday_check"
    CHECK (EXTRACT(ISODOW FROM "date") < 6);

-- Dar de baja a un alumno del comedor ya no borra su beca ni su tipo de comida (US-COMEDOR-2): se
-- conservan para cuando vuelva. Sigue vigente `students_scholarship_check` (con comedor, la beca tiene
-- respuesta).
ALTER TABLE "students" DROP CONSTRAINT "students_cafeteria_check";
