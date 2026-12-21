/** Índice único del email de `users`, según lo nombra PostgreSQL. */
export const EMAIL_UNIQUE_INDEX = 'users_email_key';

/** Índice único del nombre normalizado de un curso dentro de su colegio. */
export const COURSE_UNIQUE_INDEX = 'courses_school_id_normalized_name_key';

/** Índice único del nombre normalizado de un calendario base dentro de su colegio. */
export const CALENDAR_UNIQUE_INDEX = 'calendars_school_id_normalized_name_key';

/** Índice único del nombre normalizado de una asignatura dentro de su colegio. */
export const SUBJECT_NAME_UNIQUE_INDEX = 'subjects_school_id_normalized_name_key';

/** Índice único del código normalizado de una asignatura dentro de su colegio (los nulos no cuentan). */
export const SUBJECT_CODE_UNIQUE_INDEX = 'subjects_school_id_normalized_code_key';

/** Índice único del nombre normalizado de un tipo de comida dentro de su colegio. */
export const MEAL_TYPE_NAME_UNIQUE_INDEX = 'meal_types_school_id_normalized_name_key';

/** Índice único del color de un tipo de comida dentro de su colegio (US-CONFIG-MEALS_b). */
export const MEAL_TYPE_COLOR_UNIQUE_INDEX = 'meal_types_school_id_color_key';

/** Índice único del tutor de una clase: un profesor tutoriza como mucho una clase. */
export const CLASS_TUTOR_UNIQUE_INDEX = 'classes_tutor_id_key';

/** Índice único parcial de `access_links`: un solo restablecimiento abierto por usuario. */
export const PENDING_RESET_UNIQUE_INDEX = 'access_links_pending_reset_user_key';

/**
 * Nombre del índice único violado, si el error es una violación de unicidad de Prisma (P2002).
 * Con el adaptador de PostgreSQL el índice llega en `meta.driverAdapterError.cause.constraint`,
 * no en `meta.target`.
 */
export function violatedUniqueIndex(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('code' in error) || error.code !== 'P2002') {
    return undefined;
  }
  const meta = 'meta' in error ? (error.meta as Record<string, unknown> | undefined) : undefined;
  const adapterError = meta?.driverAdapterError as { cause?: { constraint?: { index?: unknown } } };
  const index = adapterError?.cause?.constraint?.index;
  return typeof index === 'string' ? index : undefined;
}

/** Índice único parcial de `schedule_generations`: una sola generación en curso (`QUEUED` o `RUNNING`) por colegio. */
export const GENERATION_IN_PROGRESS_UNIQUE_INDEX = 'schedule_generations_in_progress_key';

/** Índice único parcial de `schedules`: un solo oficial vigente (sin sustituir) por colegio. */
export const OFFICIAL_SCHEDULE_UNIQUE_INDEX = 'schedules_official_key';

/** Índice único del nombre normalizado de un calendario del comedor dentro de su colegio (vigentes y archivados). */
export const DINING_CALENDAR_NAME_UNIQUE_INDEX = 'dining_calendars_school_id_normalized_name_key';

/** Índice único parcial de `dining_calendars`: un solo calendario del comedor vigente (sin archivar) por colegio. */
export const DINING_CALENDAR_ACTIVE_UNIQUE_INDEX = 'dining_calendars_active_school_key';
