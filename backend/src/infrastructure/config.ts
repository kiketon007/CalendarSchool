import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { isRealIsoDate } from '../domain/time/isoDate.js';
import type { Logger } from './logger.js';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

/** Los motores de generación de horarios que se pueden elegir por despliegue (`SCHEDULE_ENGINE`). */
const SCHEDULE_ENGINES = ['BACKTRACKING', 'ORTOOLS'] as const;

/**
 * El punto de entrada del motor de Python, resuelto desde este fichero y no desde el directorio de trabajo:
 * `src/infrastructure` y `dist/infrastructure` están a la misma profundidad de la raíz del repositorio.
 */
const ORTOOLS_SCRIPT = fileURLToPath(new URL('../../../solver-ortools/cli.py', import.meta.url));

/** Longitud mínima del secreto de firma de los JWT (HS256): 256 bits si es ASCII. */
const MIN_JWT_SECRET_LENGTH = 32;

/**
 * Origen de la aplicación (esquema, host y puerto), sin ruta, query ni credenciales.
 * Se normaliza a `URL.origin` para compararlo tal cual con la cabecera `Origin`.
 */
const appOriginSchema = z.string().transform((value, context) => {
  const url = URL.canParse(value) ? new URL(value) : undefined;
  const isOriginOnly =
    url !== undefined &&
    (url.protocol === 'http:' || url.protocol === 'https:') &&
    url.pathname === '/' &&
    url.search === '' &&
    url.hash === '' &&
    url.username === '' &&
    url.password === '';
  if (!isOriginOnly) {
    context.addIssue({ code: 'custom', message: 'APP_ORIGIN no es un origen http(s) válido' });
    return z.NEVER;
  }
  return url.origin;
});

/** Longitud de la clave AES-256 que cifra el token de renovación de Google, en bytes. */
const GOOGLE_TOKEN_KEY_BYTES = 32;

/** La clave de cifrado: exactamente 32 bytes en base64 canónico. El valor nunca aparece en el error. */
const encryptionKeySchema = z.string().transform((value, context) => {
  const key = Buffer.from(value, 'base64');
  if (key.length !== GOOGLE_TOKEN_KEY_BYTES || key.toString('base64') !== value) {
    context.addIssue({
      code: 'custom',
      message: 'GOOGLE_TOKEN_ENCRYPTION_KEY no son 32 bytes en base64',
    });
    return z.NEVER;
  }
  return key;
});

/** Variables de Google Drive: van las tres juntas o ninguna. */
const GOOGLE_DRIVE_VARIABLES = [
  'GOOGLE_OAUTH_CLIENT_ID',
  'GOOGLE_OAUTH_CLIENT_SECRET',
  'GOOGLE_TOKEN_ENCRYPTION_KEY',
] as const;

/** Longitud mínima del secreto compartido con CloudFront (cabecera `X-Origin-Verify`). */
const MIN_ORIGIN_VERIFY_SECRET_LENGTH = 32;

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
    DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\/.+/),
    JWT_SECRET: z.string().min(MIN_JWT_SECRET_LENGTH),
    APP_ORIGIN: appOriginSchema,
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
    REGISTRATION_ATTEMPTS_MAX: z.coerce.number().int().min(1).default(5),
    LOGIN_ATTEMPTS_MAX: z.coerce.number().int().min(1).default(10),
    INVITATION_ATTEMPTS_MAX: z.coerce.number().int().min(1).default(10),
    PASSWORD_RESET_ATTEMPTS_MAX: z.coerce.number().int().min(1).default(10),
    SCHEDULE_MAX_SECONDS: z.coerce.number().int().min(5).max(240).default(120),
    SCHEDULE_WORKER_FUNCTION_NAME: z.string().min(1).optional(),
    SCHEDULE_ENGINE: z.enum(SCHEDULE_ENGINES).default('BACKTRACKING'),
    SCHEDULE_ORTOOLS_PYTHON: z.string().min(1).default('python3'),
    SCHEDULE_ORTOOLS_FUNCTION_NAME: z.string().min(1).optional(),
    ORIGIN_VERIFY_SECRET: z.string().min(MIN_ORIGIN_VERIFY_SECRET_LENGTH).optional(),
    BUSINESS_DATE_OVERRIDE: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/u)
      .refine((value) => isRealIsoDate(value))
      .optional(),
    RECAPTCHA_V3_SECRET: z.string().min(1).optional(),
    RECAPTCHA_V2_SECRET: z.string().min(1).optional(),
    GOOGLE_OAUTH_CLIENT_ID: z.string().min(1).optional(),
    GOOGLE_OAUTH_CLIENT_SECRET: z.string().min(1).optional(),
    GOOGLE_TOKEN_ENCRYPTION_KEY: encryptionKeySchema.optional(),
  })
  .superRefine((env, context) => {
    // Los dos secretos van juntos, y en producción son obligatorios: sin ellos se usaría el
    // verificador falso, que acepta casi cualquier token y nunca debe llegar a producción.
    const required = env.NODE_ENV === 'production';
    // Fijar «hoy» solo sirve para los E2E: en producción cambiaría el día de todas las reglas del comedor.
    if (required && env.BUSINESS_DATE_OVERRIDE !== undefined) {
      context.addIssue({
        code: 'custom',
        path: ['BUSINESS_DATE_OVERRIDE'],
        message: 'BUSINESS_DATE_OVERRIDE no se admite en producción',
      });
    }
    // Sin la cabecera secreta, en producción cualquiera podría saltarse CloudFront y elegir su IP.
    if (required && env.ORIGIN_VERIFY_SECRET === undefined) {
      context.addIssue({
        code: 'custom',
        path: ['ORIGIN_VERIFY_SECRET'],
        message: 'ORIGIN_VERIFY_SECRET es obligatoria',
      });
    }
    for (const name of ['RECAPTCHA_V3_SECRET', 'RECAPTCHA_V2_SECRET'] as const) {
      const other =
        name === 'RECAPTCHA_V3_SECRET' ? env.RECAPTCHA_V2_SECRET : env.RECAPTCHA_V3_SECRET;
      if (env[name] === undefined && (required || other !== undefined)) {
        context.addIssue({ code: 'custom', path: [name], message: `${name} es obligatoria` });
      }
    }
    // Google Drive es opcional también en producción (sin él, la conexión no está disponible), pero si se
    // configura, van las tres: un cliente sin clave de cifrado no podría guardar el token.
    const googleDefined = GOOGLE_DRIVE_VARIABLES.some((name) => env[name] !== undefined);
    for (const name of GOOGLE_DRIVE_VARIABLES) {
      if (googleDefined && env[name] === undefined) {
        context.addIssue({ code: 'custom', path: [name], message: `${name} es obligatoria` });
      }
    }
  });

export type LogLevel = (typeof LOG_LEVELS)[number];

export interface AppConfig {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  logLevel: LogLevel;
  databaseUrl: string;
  /** Secreto de firma de los access tokens. Nunca se registra en los logs. */
  jwtSecret: string;
  /** Único origen desde el que se aceptan las peticiones que usan la cookie de sesión. */
  appOrigin: string;
  /** Proxies de confianza delante del backend: de ellos depende la IP del cliente (`trust proxy`). */
  trustProxyHops: number;
  /** Máximo de intentos de registro por IP en la ventana de 15 minutos. */
  registrationAttemptsMax: number;
  /** Máximo de intentos fallidos de login por IP en la ventana de 15 minutos (US02). */
  loginAttemptsMax: number;
  /** Máximo de consultas o aceptaciones de invitaciones con un enlace no válido por IP en la ventana de 15 minutos (US02_b4). */
  invitationAttemptsMax: number;
  /** Máximo de consultas o confirmaciones de restablecimientos con un enlace no válido por IP en la ventana de 15 minutos (US02_c). */
  passwordResetAttemptsMax: number;
  /** Tiempo máximo de la búsqueda de un horario, en segundos (5 a 240, 120 por defecto; US-ALGO-RUN). */
  scheduleMaxSeconds: number;
  /**
   * Nombre de la Lambda que ejecuta las generaciones de horarios. Ausente en local y en los tests: la generación se
   * ejecuta en el mismo proceso.
   */
  scheduleWorkerFunctionName: string | undefined;
  /** El motor de generación de horarios de este despliegue (`SCHEDULE_ENGINE`): `BACKTRACKING` por defecto. */
  scheduleEngine: (typeof SCHEDULE_ENGINES)[number];
  /** El ejecutable de Python que lanza el motor de OR-Tools (`SCHEDULE_ORTOOLS_PYTHON`). */
  scheduleOrToolsPython: string;
  /**
   * Nombre de la Lambda de OR-Tools (AWS). Ausente en local, en CI y en los tests: el motor se lanza como proceso
   * hijo de Python. Solo se usa con `SCHEDULE_ENGINE=ORTOOLS`.
   */
  scheduleOrToolsFunctionName: string | undefined;
  /** La ruta de `solver-ortools/cli.py`, resuelta desde este fichero. */
  scheduleOrToolsScript: string;
  /**
   * Valor que CloudFront envía en `X-Origin-Verify`. Ausente fuera de producción: no se verifica
   * el origen. Nunca se registra en los logs.
   */
  originVerifySecret: string | undefined;
  /**
   * Día fijo (`AAAA-MM-DD`) que sustituye al «hoy» de Madrid en las reglas del comedor. Solo para los E2E
   * (`BUSINESS_DATE_OVERRIDE`): la configuración la rechaza en producción.
   */
  businessDateOverride: string | undefined;
  /**
   * Secretos de reCAPTCHA (v3 por score y v2 de reto). Ausente fuera de producción: se usa el
   * verificador falso. Nunca se registran en los logs.
   */
  recaptcha: { v3Secret: string; v2Secret: string } | undefined;
  /**
   * Cliente OAuth de Google y clave AES-256 (32 bytes) que cifra el token de renovación (US-CONFIG-DRIVE).
   * Ausente: no hay conexión con Google Drive (en desarrollo y tests, la pasarela falsa). Nunca se registra.
   */
  googleDrive: { clientId: string; clientSecret: string; encryptionKey: Buffer } | undefined;
}

/**
 * Error de configuración. Solo expone los nombres de las variables inválidas,
 * nunca sus valores, porque pueden contener credenciales.
 */
export class ConfigError extends Error {
  constructor(public readonly invalidVariables: string[]) {
    super(`Configuración inválida: revisa las variables de entorno ${invalidVariables.join(', ')}`);
    this.name = 'ConfigError';
  }
}

/**
 * Valida las variables de entorno y devuelve la configuración tipada de la aplicación.
 * Recibe el entorno por parámetro para poder probarla sin tocar process.env;
 * solo los puntos de entrada (`server.ts` y `lambda.ts`) la invocan, a través de `loadConfigOrLog`.
 */
export function loadConfig(env: Record<string, string | undefined>): AppConfig {
  const result = envSchema.safeParse(env);

  if (!result.success) {
    const invalidVariables = [
      ...new Set(result.error.issues.map((issue) => String(issue.path[0]))),
    ];
    throw new ConfigError(invalidVariables.sort());
  }

  return {
    nodeEnv: result.data.NODE_ENV,
    port: result.data.PORT,
    logLevel: result.data.LOG_LEVEL,
    databaseUrl: result.data.DATABASE_URL,
    jwtSecret: result.data.JWT_SECRET,
    appOrigin: result.data.APP_ORIGIN,
    trustProxyHops: result.data.TRUST_PROXY_HOPS,
    registrationAttemptsMax: result.data.REGISTRATION_ATTEMPTS_MAX,
    loginAttemptsMax: result.data.LOGIN_ATTEMPTS_MAX,
    invitationAttemptsMax: result.data.INVITATION_ATTEMPTS_MAX,
    passwordResetAttemptsMax: result.data.PASSWORD_RESET_ATTEMPTS_MAX,
    scheduleMaxSeconds: result.data.SCHEDULE_MAX_SECONDS,
    scheduleWorkerFunctionName: result.data.SCHEDULE_WORKER_FUNCTION_NAME,
    scheduleEngine: result.data.SCHEDULE_ENGINE,
    scheduleOrToolsPython: result.data.SCHEDULE_ORTOOLS_PYTHON,
    scheduleOrToolsFunctionName: result.data.SCHEDULE_ORTOOLS_FUNCTION_NAME,
    scheduleOrToolsScript: ORTOOLS_SCRIPT,
    originVerifySecret: result.data.ORIGIN_VERIFY_SECRET,
    businessDateOverride: result.data.BUSINESS_DATE_OVERRIDE,
    recaptcha:
      result.data.RECAPTCHA_V3_SECRET !== undefined && result.data.RECAPTCHA_V2_SECRET !== undefined
        ? { v3Secret: result.data.RECAPTCHA_V3_SECRET, v2Secret: result.data.RECAPTCHA_V2_SECRET }
        : undefined,
    googleDrive:
      result.data.GOOGLE_OAUTH_CLIENT_ID !== undefined &&
      result.data.GOOGLE_OAUTH_CLIENT_SECRET !== undefined &&
      result.data.GOOGLE_TOKEN_ENCRYPTION_KEY !== undefined
        ? {
            clientId: result.data.GOOGLE_OAUTH_CLIENT_ID,
            clientSecret: result.data.GOOGLE_OAUTH_CLIENT_SECRET,
            encryptionKey: result.data.GOOGLE_TOKEN_ENCRYPTION_KEY,
          }
        : undefined,
  };
}

/**
 * Carga la configuración y, si es inválida, registra una única línea JSON de nivel `fatal` con los
 * nombres de las variables (nunca sus valores) antes de relanzar el error. Así el log de arranque,
 * en local o en CloudWatch, es una línea estructurada y no la traza de Node. Cada punto de entrada
 * decide cómo terminar: `server.ts` sale con código 1 y `lambda.ts` deja fallar la inicialización.
 */
export function loadConfigOrLog(
  env: Record<string, string | undefined>,
  logger: Logger,
): AppConfig {
  try {
    return loadConfig(env);
  } catch (error) {
    if (error instanceof ConfigError) {
      logger.fatal({ invalidVariables: error.invalidVariables }, 'Configuración inválida');
    }
    throw error;
  }
}
