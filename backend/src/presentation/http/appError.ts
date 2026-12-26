/**
 * Códigos de error de la API. Deben coincidir con `ErrorCode` de docs/api-spec.yml;
 * lo comprueba `appError.test.ts`.
 */
export const ERROR_CODES = [
  'NOT_FOUND',
  'INVALID_JSON',
  'PAYLOAD_TOO_LARGE',
  'UNSUPPORTED_MEDIA_TYPE',
  'INTERNAL_ERROR',
  'REQUEST_TIMEOUT',
  'DATABASE_UNAVAILABLE',
  'VALIDATION_ERROR',
  'EMAIL_ALREADY_REGISTERED',
  'SCHOOL_ALREADY_REGISTERED',
  'CAPTCHA_CHALLENGE_REQUIRED',
  'CAPTCHA_FAILED',
  'TOO_MANY_REQUESTS',
  'INVALID_SESSION',
  'ORIGIN_NOT_ALLOWED',
  'CAPTCHA_UNAVAILABLE',
  'INVALID_CREDENTIALS',
  'ACCOUNT_SUSPENDED',
  'FORBIDDEN',
  'LAST_ADMIN_REQUIRED',
  'CANNOT_SUSPEND_SELF',
  'USER_NOT_ACTIVE',
  'ACCESS_LINK_INVALID',
  'COURSE_ALREADY_EXISTS',
  'COURSE_CHANGED',
  'CLASS_ALREADY_HAS_TUTOR',
  'PROFESSOR_ALREADY_TUTOR',
  'CALENDAR_ALREADY_EXISTS',
  'SUBJECT_ALREADY_EXISTS',
  'SUBJECT_CODE_ALREADY_EXISTS',
  'MEAL_TYPE_ALREADY_EXISTS',
  'MEAL_TYPE_COLOR_IN_USE',
  'MEAL_TYPE_LIMIT_REACHED',
  'COURSE_HAS_NO_CALENDAR',
  'SCHEDULE_NOT_READY',
  'GENERATION_IN_PROGRESS',
  'GENERATION_NOT_CANCELLABLE',
  'SCHEDULE_NOT_DRAFT',
  'DINING_CALENDAR_ALREADY_EXISTS',
  'DINING_CALENDAR_ALREADY_ACTIVE',
  'DINING_CALENDAR_ARCHIVED',
  'DINING_DAY_NOT_OPEN',
  'DINING_CALENDAR_DAYS_WITHOUT_LIST',
  'GOOGLE_DRIVE_NOT_CONFIGURED',
  'GOOGLE_DRIVE_NOT_CONNECTED',
  'GOOGLE_DRIVE_CONNECTION_INVALID',
  'GOOGLE_DRIVE_FOLDER_UNAVAILABLE',
  'GOOGLE_DRIVE_UNAVAILABLE',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

/**
 * Error con código y estado HTTP que el manejador central traduce al formato de error común.
 * El mensaje va en castellano y está dirigido a desarrolladores: el frontend traduce por `code`.
 */
export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    public readonly httpStatus: number,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}
