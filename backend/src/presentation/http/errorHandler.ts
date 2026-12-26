import {
  GoogleDriveConnectionInvalid,
  GoogleDriveFolderUnavailable,
  GoogleDriveNotConfigured,
  GoogleDriveNotConnected,
  GoogleDriveUnavailable,
} from '../../domain/googleDrive/googleErrors.js';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import {
  CaptchaChallengeRequired,
  CaptchaFailed,
  CaptchaUnavailable,
} from '../../application/registration/captchaVerifier.js';
import { Forbidden } from '../../application/authentication/forbidden.js';
import { DatabaseUnavailable } from '../../application/databaseUnavailable.js';
import { ValidationError } from '../../application/validationError.js';
import { AccessLinkInvalid, InvitationNotFound } from '../../domain/accessLink/accessLinkErrors.js';
import { CalendarAlreadyExists } from '../../domain/calendar/calendarErrors.js';
import { CourseHasNoCalendar, SubjectCourseNotFound } from '../../domain/slots/slotsErrors.js';
import {
  CourseAlreadyExists,
  CourseChanged,
  CourseNotFound,
  ProfessorAlreadyTutor,
} from '../../domain/course/courseErrors.js';
import { TooManyAttempts } from '../../domain/attempts/tooManyAttempts.js';
import { ClassAlreadyHasTutor, ProfessorNotFound } from '../../domain/professor/professorErrors.js';
import {
  GenerationInProgress,
  GenerationNotCancellable,
  GenerationNotFound,
  ScheduleNotReady,
} from '../../domain/schedule/generationErrors.js';
import { ScheduleNotDraft, ScheduleNotFound } from '../../domain/schedule/scheduleErrors.js';
import { AccountSuspended, InvalidCredentials } from '../../domain/login/loginErrors.js';
import {
  EmailAlreadyRegistered,
  SchoolAlreadyRegistered,
} from '../../domain/registration/registrationErrors.js';
import { InvalidSession } from '../../domain/session/sessionErrors.js';
import { CalendarNotFound } from '../../domain/calendar/calendarErrors.js';
import {
  DiningCalendarAlreadyActive,
  DiningCalendarAlreadyExists,
  DiningCalendarArchived,
  DiningCalendarDaysWithoutList,
  DiningAttendanceListNotFound,
  DiningCalendarNotFound,
  DiningClassNotFound,
  DiningDayNotOpen,
} from '../../domain/dining/diningErrors.js';
import { StudentNotFound } from '../../domain/student/studentErrors.js';
import {
  MealTypeAlreadyExists,
  MealTypeColorInUse,
  MealTypeLimitReached,
  MealTypeNotFound,
} from '../../domain/mealType/mealTypeErrors.js';
import {
  SubjectAlreadyExists,
  SubjectCodeAlreadyExists,
  SubjectNotFound,
} from '../../domain/subject/subjectErrors.js';
import {
  CannotSuspendSelf,
  LastAdminRequired,
  UserNotActive,
  UserNotFound,
} from '../../domain/user/userManagementErrors.js';
import type { Logger } from '../../infrastructure/logger.js';
import { AppError } from './appError.js';
import { sendError, sendValidationError } from './responses.js';

/** Responde 404 NOT_FOUND en JSON a cualquier ruta de la API que no exista. */
export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(new AppError('NOT_FOUND', 404, 'La ruta solicitada no existe'));
};

/**
 * Errores de cliente de `express.json()`, identificados por su campo `type`. Sin esta
 * traducción caerían en 500 INTERNAL_ERROR y se registrarían como fallos del servidor.
 */
const BODY_PARSER_ERRORS: Record<string, AppError> = {
  'entity.parse.failed': new AppError(
    'INVALID_JSON',
    400,
    'El cuerpo de la petición no es JSON válido',
  ),
  'entity.too.large': new AppError(
    'PAYLOAD_TOO_LARGE',
    413,
    'El cuerpo de la petición supera el tamaño máximo permitido',
  ),
  'charset.unsupported': new AppError(
    'UNSUPPORTED_MEDIA_TYPE',
    415,
    'La codificación del cuerpo de la petición no está soportada',
  ),
  'encoding.unsupported': new AppError(
    'UNSUPPORTED_MEDIA_TYPE',
    415,
    'La codificación del cuerpo de la petición no está soportada',
  ),
};

/** Devuelve el error de aplicación equivalente a un error de `express.json()`, si lo es. */
function bodyParserError(error: unknown): AppError | undefined {
  if (typeof error !== 'object' || error === null || !('type' in error)) {
    return undefined;
  }
  const { type } = error;
  return typeof type === 'string' && Object.hasOwn(BODY_PARSER_ERRORS, type)
    ? BODY_PARSER_ERRORS[type]
    : undefined;
}

/** Errores de dominio y de aplicación con su equivalente HTTP; el mensaje es el del propio error. */
function domainError(error: unknown): AppError | undefined {
  if (error instanceof EmailAlreadyRegistered) {
    return new AppError('EMAIL_ALREADY_REGISTERED', 409, error.message);
  }
  if (error instanceof SchoolAlreadyRegistered) {
    return new AppError('SCHOOL_ALREADY_REGISTERED', 409, error.message);
  }
  if (error instanceof CaptchaChallengeRequired) {
    return new AppError('CAPTCHA_CHALLENGE_REQUIRED', 422, error.message);
  }
  if (error instanceof CaptchaFailed) {
    return new AppError('CAPTCHA_FAILED', 422, error.message);
  }
  if (error instanceof InvalidSession) {
    // La causa (`reason`) solo va al log del caso de uso: el mensaje es el mismo para todas.
    return new AppError('INVALID_SESSION', 401, error.message);
  }
  if (error instanceof InvalidCredentials) {
    // La causa (`reason`) solo va al log del caso de uso: el mensaje es el mismo para un email que no
    // existe, una contraseña incorrecta y un usuario eliminado.
    return new AppError('INVALID_CREDENTIALS', 401, error.message);
  }
  if (error instanceof AccountSuspended) {
    return new AppError('ACCOUNT_SUSPENDED', 403, error.message);
  }
  if (error instanceof Forbidden) {
    // Los roles (`currentRole`, `requiredRole`) solo van al log del middleware.
    return new AppError('FORBIDDEN', 403, error.message);
  }
  if (error instanceof UserNotFound) {
    // Otro colegio, inexistente, eliminado o un id mal formado: no se distingue el caso.
    return new AppError('NOT_FOUND', 404, error.message);
  }
  if (error instanceof InvitationNotFound) {
    // Otro colegio, inexistente, un id mal formado o un enlace que no es una invitación: no se distingue el caso.
    return new AppError('NOT_FOUND', 404, error.message);
  }
  if (error instanceof AccessLinkInvalid) {
    // La causa (`reason`) solo va al log del caso de uso: caducado, usado, revocado o inexistente dan lo mismo.
    return new AppError('ACCESS_LINK_INVALID', 410, error.message);
  }
  if (error instanceof ProfessorNotFound) {
    // Otro colegio, inexistente o un id mal formado: no se distingue el caso.
    return new AppError('NOT_FOUND', 404, error.message);
  }
  if (error instanceof CalendarNotFound) {
    // Otro colegio, inexistente o un id mal formado: no se distingue el caso.
    return new AppError('NOT_FOUND', 404, error.message);
  }
  if (error instanceof GenerationNotFound) {
    // Otro colegio, inexistente o un id mal formado: no se distingue el caso.
    return new AppError('NOT_FOUND', 404, error.message);
  }
  if (error instanceof ScheduleNotFound) {
    // Otro colegio, inexistente (p. ej. un borrador que sustituyó otra generación) o un id mal formado.
    return new AppError('NOT_FOUND', 404, error.message);
  }
  if (error instanceof ScheduleNotDraft) {
    return new AppError('SCHEDULE_NOT_DRAFT', 409, error.message);
  }
  if (error instanceof ScheduleNotReady) {
    return new AppError('SCHEDULE_NOT_READY', 409, error.message);
  }
  if (error instanceof GenerationInProgress) {
    return new AppError('GENERATION_IN_PROGRESS', 409, error.message);
  }
  if (error instanceof GenerationNotCancellable) {
    return new AppError('GENERATION_NOT_CANCELLABLE', 409, error.message);
  }
  if (error instanceof GoogleDriveNotConfigured) {
    return new AppError('GOOGLE_DRIVE_NOT_CONFIGURED', 409, error.message);
  }
  if (error instanceof GoogleDriveNotConnected) {
    return new AppError('GOOGLE_DRIVE_NOT_CONNECTED', 409, error.message);
  }
  if (error instanceof GoogleDriveConnectionInvalid) {
    return new AppError('GOOGLE_DRIVE_CONNECTION_INVALID', 409, error.message);
  }
  if (error instanceof GoogleDriveFolderUnavailable) {
    return new AppError('GOOGLE_DRIVE_FOLDER_UNAVAILABLE', 409, error.message);
  }
  if (error instanceof GoogleDriveUnavailable) {
    return new AppError('GOOGLE_DRIVE_UNAVAILABLE', 503, error.message);
  }
  if (error instanceof MealTypeNotFound) {
    // Otro colegio, inexistente o un id mal formado: no se distingue el caso.
    return new AppError('NOT_FOUND', 404, error.message);
  }
  if (error instanceof SubjectNotFound) {
    // Otro colegio, inexistente o un id mal formado: no se distingue el caso.
    return new AppError('NOT_FOUND', 404, error.message);
  }
  if (error instanceof StudentNotFound) {
    // Otro colegio, inexistente o un id mal formado: no se distingue el caso.
    return new AppError('NOT_FOUND', 404, error.message);
  }
  if (error instanceof CourseNotFound) {
    // Otro colegio, inexistente o un id mal formado: no se distingue el caso.
    return new AppError('NOT_FOUND', 404, error.message);
  }
  if (error instanceof SubjectCourseNotFound) {
    // Otro colegio, inexistente, un id mal formado o una asignatura que no se imparte en el curso.
    return new AppError('NOT_FOUND', 404, error.message);
  }
  if (error instanceof CourseHasNoCalendar) {
    return new AppError('COURSE_HAS_NO_CALENDAR', 409, error.message);
  }
  if (error instanceof CourseAlreadyExists) {
    return new AppError('COURSE_ALREADY_EXISTS', 409, error.message);
  }
  if (error instanceof CalendarAlreadyExists) {
    return new AppError('CALENDAR_ALREADY_EXISTS', 409, error.message);
  }
  if (error instanceof DiningCalendarAlreadyExists) {
    return new AppError('DINING_CALENDAR_ALREADY_EXISTS', 409, error.message);
  }
  if (error instanceof DiningCalendarAlreadyActive) {
    return new AppError('DINING_CALENDAR_ALREADY_ACTIVE', 409, error.message);
  }
  if (error instanceof DiningCalendarArchived) {
    return new AppError('DINING_CALENDAR_ARCHIVED', 409, error.message);
  }
  if (
    error instanceof DiningCalendarNotFound ||
    error instanceof DiningClassNotFound ||
    error instanceof DiningAttendanceListNotFound
  ) {
    return new AppError('NOT_FOUND', 404, error.message);
  }
  if (error instanceof DiningDayNotOpen) {
    return new AppError('DINING_DAY_NOT_OPEN', 409, error.message);
  }
  if (error instanceof DiningCalendarDaysWithoutList) {
    return new AppError('DINING_CALENDAR_DAYS_WITHOUT_LIST', 409, error.message);
  }
  if (error instanceof SubjectAlreadyExists) {
    return new AppError('SUBJECT_ALREADY_EXISTS', 409, error.message);
  }
  if (error instanceof SubjectCodeAlreadyExists) {
    return new AppError('SUBJECT_CODE_ALREADY_EXISTS', 409, error.message);
  }
  if (error instanceof MealTypeAlreadyExists) {
    return new AppError('MEAL_TYPE_ALREADY_EXISTS', 409, error.message);
  }
  if (error instanceof MealTypeColorInUse) {
    return new AppError('MEAL_TYPE_COLOR_IN_USE', 409, error.message);
  }
  if (error instanceof MealTypeLimitReached) {
    return new AppError('MEAL_TYPE_LIMIT_REACHED', 409, error.message);
  }
  if (error instanceof CourseChanged) {
    return new AppError('COURSE_CHANGED', 409, error.message);
  }
  if (error instanceof ProfessorAlreadyTutor) {
    return new AppError('PROFESSOR_ALREADY_TUTOR', 409, error.message);
  }
  if (error instanceof ClassAlreadyHasTutor) {
    return new AppError('CLASS_ALREADY_HAS_TUTOR', 409, error.message);
  }
  if (error instanceof LastAdminRequired) {
    return new AppError('LAST_ADMIN_REQUIRED', 409, error.message);
  }
  if (error instanceof CannotSuspendSelf) {
    return new AppError('CANNOT_SUSPEND_SELF', 409, error.message);
  }
  if (error instanceof UserNotActive) {
    return new AppError('USER_NOT_ACTIVE', 409, error.message);
  }
  return undefined;
}

/** Manejador central de errores: traduce cualquier error al formato de error común. */
export function errorHandler(logger: Logger): ErrorRequestHandler {
  return (error: unknown, _req, res, _next) => {
    // La respuesta ya se envió (p. ej. el 503 del timeout): el error lo produce un handler
    // que intenta responder tarde y se descarta, porque no se puede enviar otra respuesta.
    if (res.headersSent) {
      logger.debug('Se descarta un error producido después de enviar la respuesta');
      return;
    }

    if (error instanceof DatabaseUnavailable) {
      // La causa solo va al log: la respuesta nunca expone detalles de la base de datos.
      logger.error({ err: error }, 'La base de datos no está disponible');
      sendError(res, 503, 'DATABASE_UNAVAILABLE', error.message);
      return;
    }

    if (error instanceof CaptchaUnavailable) {
      // La causa (timeout, error de Google o secreto inválido) solo va al log, como la de la base
      // de datos: la respuesta nunca la expone. Se falla cerrado: no se procesa el registro.
      logger.error({ err: error }, 'No se ha podido verificar el captcha');
      sendError(res, 503, 'CAPTCHA_UNAVAILABLE', error.message);
      return;
    }

    if (error instanceof ValidationError) {
      sendValidationError(res, error.message, error.details);
      return;
    }

    if (error instanceof TooManyAttempts) {
      // El mensaje no revela la clave ni cuántos intentos hay; el tiempo de espera va en la cabecera.
      res.setHeader('Retry-After', String(error.retryAfterSeconds));
      sendError(res, 429, 'TOO_MANY_REQUESTS', error.message);
      return;
    }

    const appError =
      error instanceof AppError ? error : (domainError(error) ?? bodyParserError(error));
    if (appError) {
      sendError(res, appError.httpStatus, appError.code, appError.message);
      return;
    }

    logger.error({ err: error }, 'Error no controlado al procesar la petición');
    sendError(res, 500, 'INTERNAL_ERROR', 'Error interno del servidor');
  };
}
