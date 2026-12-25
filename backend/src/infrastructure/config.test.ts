import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig, loadConfigOrLog } from './config.js';
import { createLogger } from './logger.js';

/** Plantilla versionada del entorno, resuelta desde este fichero y no desde el cwd. */
const envExampleUrl = new URL('../../.env.example', import.meta.url);

const jwtSecret = 'dev-only-jwt-secret-0123456789abcdef';

const originVerifySecret = 'origin-verify-secret-0123456789abcdef';

const validEnv = {
  NODE_ENV: 'development',
  PORT: '3000',
  LOG_LEVEL: 'info',
  DATABASE_URL: 'postgresql://user:secret@localhost:5432/calendarschool',
  JWT_SECRET: jwtSecret,
  APP_ORIGIN: 'http://localhost:5173',
};

describe('loadConfig', () => {
  it('returns a typed config when every variable is valid', () => {
    const config = loadConfig(validEnv);

    expect(config).toEqual({
      nodeEnv: 'development',
      port: 3000,
      logLevel: 'info',
      databaseUrl: 'postgresql://user:secret@localhost:5432/calendarschool',
      jwtSecret,
      appOrigin: 'http://localhost:5173',
      trustProxyHops: 0,
      registrationAttemptsMax: 5,
      loginAttemptsMax: 10,
      invitationAttemptsMax: 10,
      passwordResetAttemptsMax: 10,
      scheduleMaxSeconds: 120,
      scheduleEngine: 'BACKTRACKING',
      scheduleOrToolsPython: 'python3',
      scheduleOrToolsFunctionName: undefined,
      scheduleOrToolsScript: expect.stringMatching(/solver-ortools[\\/]cli\.py$/) as string,
    });
  });

  it('applies defaults for optional variables', () => {
    const config = loadConfig({
      DATABASE_URL: validEnv.DATABASE_URL,
      JWT_SECRET: validEnv.JWT_SECRET,
      APP_ORIGIN: validEnv.APP_ORIGIN,
    });

    expect(config.nodeEnv).toBe('development');
    expect(config.port).toBe(3000);
    expect(config.logLevel).toBe('info');
  });

  it('fails naming DATABASE_URL when it is missing', () => {
    const { DATABASE_URL: _omitted, ...env } = validEnv;

    expect(() => loadConfig(env)).toThrow(ConfigError);
    expect(() => loadConfig(env)).toThrow(/DATABASE_URL/);
  });

  it('fails when DATABASE_URL is not a PostgreSQL URL', () => {
    expect(() => loadConfig({ ...validEnv, DATABASE_URL: 'mysql://localhost/db' })).toThrow(
      /DATABASE_URL/,
    );
  });

  it('fails naming PORT when it is not a valid port number', () => {
    expect(() => loadConfig({ ...validEnv, PORT: 'abc' })).toThrow(/PORT/);
    expect(() => loadConfig({ ...validEnv, PORT: '70000' })).toThrow(/PORT/);
  });

  it('fails naming NODE_ENV and LOG_LEVEL when they are not allowed values', () => {
    expect(() => loadConfig({ ...validEnv, NODE_ENV: 'staging' })).toThrow(/NODE_ENV/);
    expect(() => loadConfig({ ...validEnv, LOG_LEVEL: 'verbose' })).toThrow(/LOG_LEVEL/);
  });

  it('never includes the value of an invalid variable in the error', () => {
    const secretUrl = 'not-a-url-with-password-s3cr3t';

    expect(() => loadConfig({ ...validEnv, DATABASE_URL: secretUrl })).toThrow(
      expect.not.objectContaining({ message: expect.stringContaining('s3cr3t') }),
    );
  });

  it('lists every invalid variable in a single error', () => {
    try {
      loadConfig({ PORT: 'abc' });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigError);
      expect((error as ConfigError).invalidVariables).toEqual([
        'APP_ORIGIN',
        'DATABASE_URL',
        'JWT_SECRET',
        'PORT',
      ]);
    }
  });

  describe('session settings', () => {
    it('fails naming JWT_SECRET when it is missing', () => {
      const { JWT_SECRET: _omitted, ...env } = validEnv;

      expect(() => loadConfig(env)).toThrow(/JWT_SECRET/);
    });

    it('fails naming JWT_SECRET when it is shorter than 32 characters, without its value', () => {
      const shortSecret = 'short-secret-s3cr3t-0123456789x';
      expect(shortSecret).toHaveLength(31);

      expect(() => loadConfig({ ...validEnv, JWT_SECRET: shortSecret })).toThrow(/JWT_SECRET/);
      expect(() => loadConfig({ ...validEnv, JWT_SECRET: shortSecret })).toThrow(
        expect.not.objectContaining({ message: expect.stringContaining('s3cr3t') }),
      );
    });

    it('accepts a JWT_SECRET of exactly 32 characters', () => {
      const secret = 'a'.repeat(32);

      expect(loadConfig({ ...validEnv, JWT_SECRET: secret }).jwtSecret).toBe(secret);
    });

    it.each([
      ['without scheme', 'localhost:5173'],
      ['with a path', 'http://localhost:5173/app'],
      ['with a query', 'http://localhost:5173?x=1'],
      ['with another scheme', 'ftp://localhost:5173'],
      ['that is not a URL', 'not a url'],
    ])('fails naming APP_ORIGIN when it is a URL %s', (_case, appOrigin) => {
      expect(() => loadConfig({ ...validEnv, APP_ORIGIN: appOrigin })).toThrow(/APP_ORIGIN/);
    });

    it('normalizes APP_ORIGIN to its origin', () => {
      expect(
        loadConfig({ ...validEnv, APP_ORIGIN: 'https://App.Example.com:443/' }).appOrigin,
      ).toBe('https://app.example.com');
    });
  });

  describe('attempt limiting settings', () => {
    it('defaults to no trusted proxies, 5 registration attempts, 10 failed login attempts and 10 invalid invitation links', () => {
      const config = loadConfig(validEnv);

      expect(config.trustProxyHops).toBe(0);
      expect(config.registrationAttemptsMax).toBe(5);
      expect(config.loginAttemptsMax).toBe(10);
      expect(config.invitationAttemptsMax).toBe(10);
      expect(config.passwordResetAttemptsMax).toBe(10);
    });

    it('accepts explicit values', () => {
      const config = loadConfig({
        ...validEnv,
        TRUST_PROXY_HOPS: '2',
        REGISTRATION_ATTEMPTS_MAX: '1000',
        LOGIN_ATTEMPTS_MAX: '1000',
        INVITATION_ATTEMPTS_MAX: '1000',
        PASSWORD_RESET_ATTEMPTS_MAX: '1000',
      });

      expect(config.trustProxyHops).toBe(2);
      expect(config.registrationAttemptsMax).toBe(1000);
      expect(config.loginAttemptsMax).toBe(1000);
      expect(config.invitationAttemptsMax).toBe(1000);
      expect(config.passwordResetAttemptsMax).toBe(1000);
    });

    it.each(['-1', 'abc', '1.5'])('fails naming TRUST_PROXY_HOPS when it is %s', (value) => {
      expect(() => loadConfig({ ...validEnv, TRUST_PROXY_HOPS: value })).toThrow(
        /TRUST_PROXY_HOPS/,
      );
    });

    it.each(['0', '-3', 'abc', '2.5'])(
      'fails naming REGISTRATION_ATTEMPTS_MAX when it is %s',
      (value) => {
        expect(() => loadConfig({ ...validEnv, REGISTRATION_ATTEMPTS_MAX: value })).toThrow(
          /REGISTRATION_ATTEMPTS_MAX/,
        );
      },
    );

    it.each(['0', '-3', 'abc', '2.5'])('fails naming LOGIN_ATTEMPTS_MAX when it is %s', (value) => {
      expect(() => loadConfig({ ...validEnv, LOGIN_ATTEMPTS_MAX: value })).toThrow(
        /LOGIN_ATTEMPTS_MAX/,
      );
    });

    it.each(['0', '-3', 'abc', '2.5'])(
      'fails naming INVITATION_ATTEMPTS_MAX when it is %s',
      (value) => {
        expect(() => loadConfig({ ...validEnv, INVITATION_ATTEMPTS_MAX: value })).toThrow(
          /INVITATION_ATTEMPTS_MAX/,
        );
      },
    );

    it.each(['0', '-3', 'abc', '2.5'])(
      'fails naming PASSWORD_RESET_ATTEMPTS_MAX when it is %s',
      (value) => {
        expect(() => loadConfig({ ...validEnv, PASSWORD_RESET_ATTEMPTS_MAX: value })).toThrow(
          /PASSWORD_RESET_ATTEMPTS_MAX/,
        );
      },
    );

    it('accepts a trusted proxy count of exactly 0 and an attempt maximum of exactly 1', () => {
      const config = loadConfig({
        ...validEnv,
        TRUST_PROXY_HOPS: '0',
        REGISTRATION_ATTEMPTS_MAX: '1',
        LOGIN_ATTEMPTS_MAX: '1',
        INVITATION_ATTEMPTS_MAX: '1',
        PASSWORD_RESET_ATTEMPTS_MAX: '1',
      });
      expect(config.passwordResetAttemptsMax).toBe(1);

      expect(config.trustProxyHops).toBe(0);
      expect(config.registrationAttemptsMax).toBe(1);
      expect(config.loginAttemptsMax).toBe(1);
      expect(config.invitationAttemptsMax).toBe(1);
    });
  });

  describe('reCAPTCHA settings', () => {
    const secrets = {
      RECAPTCHA_V3_SECRET: 'v3-secret-value',
      RECAPTCHA_V2_SECRET: 'v2-secret-value',
    };

    it('has no reCAPTCHA configuration without secrets outside production', () => {
      expect(loadConfig(validEnv).recaptcha).toBeUndefined();
      expect(loadConfig({ ...validEnv, NODE_ENV: 'test' }).recaptcha).toBeUndefined();
    });

    it('exposes both secrets when both are defined', () => {
      const config = loadConfig({ ...validEnv, ...secrets });

      expect(config.recaptcha).toEqual({
        v3Secret: 'v3-secret-value',
        v2Secret: 'v2-secret-value',
      });
    });

    it('fails naming the missing secret when only one is defined', () => {
      expect(() => loadConfig({ ...validEnv, RECAPTCHA_V3_SECRET: 'v3-secret-value' })).toThrow(
        /RECAPTCHA_V2_SECRET/,
      );
      expect(() => loadConfig({ ...validEnv, RECAPTCHA_V2_SECRET: 'v2-secret-value' })).toThrow(
        /RECAPTCHA_V3_SECRET/,
      );
    });

    it('fails naming both secrets in production without them, without showing any value', () => {
      const error = (() => {
        try {
          loadConfig({ ...validEnv, NODE_ENV: 'production' });
        } catch (e) {
          return e as ConfigError;
        }
        return undefined;
      })();

      expect(error).toBeInstanceOf(ConfigError);
      expect(error?.invalidVariables).toEqual([
        'ORIGIN_VERIFY_SECRET',
        'RECAPTCHA_V2_SECRET',
        'RECAPTCHA_V3_SECRET',
      ]);
      expect(error?.message).not.toContain(jwtSecret);
    });

    it('accepts production with both secrets', () => {
      const config = loadConfig({
        ...validEnv,
        NODE_ENV: 'production',
        ORIGIN_VERIFY_SECRET: originVerifySecret,
        ...secrets,
      });

      expect(config.nodeEnv).toBe('production');
      expect(config.recaptcha).toBeDefined();
    });

    it('fails naming a secret that is empty, without showing its value', () => {
      expect(() => loadConfig({ ...validEnv, ...secrets, RECAPTCHA_V3_SECRET: '' })).toThrow(
        /RECAPTCHA_V3_SECRET/,
      );
      expect(() => loadConfig({ ...validEnv, ...secrets, RECAPTCHA_V3_SECRET: '' })).toThrow(
        expect.not.objectContaining({ message: expect.stringContaining('v2-secret') }),
      );
    });
  });

  describe('Google Drive settings', () => {
    const encryptionKey = Buffer.alloc(32, 7).toString('base64');
    const google = {
      GOOGLE_OAUTH_CLIENT_ID: 'client-id-value.apps.googleusercontent.com',
      GOOGLE_OAUTH_CLIENT_SECRET: 'client-secret-value',
      GOOGLE_TOKEN_ENCRYPTION_KEY: encryptionKey,
    };

    function configError(env: Record<string, string>): ConfigError | undefined {
      try {
        loadConfig(env);
      } catch (e) {
        return e as ConfigError;
      }
      return undefined;
    }

    it('exposes the client and the key when the three variables are valid', () => {
      const config = loadConfig({ ...validEnv, ...google });

      expect(config.googleDrive).toEqual({
        clientId: google.GOOGLE_OAUTH_CLIENT_ID,
        clientSecret: google.GOOGLE_OAUTH_CLIENT_SECRET,
        encryptionKey: Buffer.alloc(32, 7),
      });
    });

    it('has no Google Drive configuration without any of them, also in production', () => {
      expect(loadConfig(validEnv).googleDrive).toBeUndefined();
      expect(
        loadConfig({
          ...validEnv,
          NODE_ENV: 'production',
          ORIGIN_VERIFY_SECRET: originVerifySecret,
          RECAPTCHA_V3_SECRET: 'v3-secret-value',
          RECAPTCHA_V2_SECRET: 'v2-secret-value',
        }).googleDrive,
      ).toBeUndefined();
    });

    it('fails naming the other two variables when only one is defined, without showing any value', () => {
      const error = configError({
        ...validEnv,
        GOOGLE_OAUTH_CLIENT_ID: google.GOOGLE_OAUTH_CLIENT_ID,
      });

      expect(error).toBeInstanceOf(ConfigError);
      expect(error?.invalidVariables).toEqual([
        'GOOGLE_OAUTH_CLIENT_SECRET',
        'GOOGLE_TOKEN_ENCRYPTION_KEY',
      ]);
      expect(error?.message).not.toContain(google.GOOGLE_OAUTH_CLIENT_ID);
    });

    it('fails naming the missing one when two are defined', () => {
      const { GOOGLE_TOKEN_ENCRYPTION_KEY: _omitted, ...withoutKey } = google;

      expect(configError({ ...validEnv, ...withoutKey })?.invalidVariables).toEqual([
        'GOOGLE_TOKEN_ENCRYPTION_KEY',
      ]);
    });

    it.each([
      ['is not base64 of 32 bytes', Buffer.alloc(16, 7).toString('base64')],
      ['is longer than 32 bytes', Buffer.alloc(33, 7).toString('base64')],
      ['is not base64', 'esto no es base64!!'],
    ])('fails naming the encryption key when it %s, without showing its value', (_name, value) => {
      const error = configError({ ...validEnv, ...google, GOOGLE_TOKEN_ENCRYPTION_KEY: value });

      expect(error?.invalidVariables).toEqual(['GOOGLE_TOKEN_ENCRYPTION_KEY']);
      expect(error?.message).not.toContain(value);
    });

    it('fails naming an empty client id', () => {
      expect(
        configError({ ...validEnv, ...google, GOOGLE_OAUTH_CLIENT_ID: '' })?.invalidVariables,
      ).toEqual(['GOOGLE_OAUTH_CLIENT_ID']);
    });
  });

  describe('schedule generation settings', () => {
    it('defaults to 120 seconds and no worker function', () => {
      const config = loadConfig(validEnv);

      expect(config.scheduleMaxSeconds).toBe(120);
      expect(config.scheduleWorkerFunctionName).toBeUndefined();
    });

    it.each(['5', '120', '240'])('accepts %s seconds', (value) => {
      expect(loadConfig({ ...validEnv, SCHEDULE_MAX_SECONDS: value }).scheduleMaxSeconds).toBe(
        Number(value),
      );
    });

    it.each(['4', '241', '0', '-1', 'abc', '60.5', ''])(
      'fails naming SCHEDULE_MAX_SECONDS when it is "%s"',
      (value) => {
        expect(() => loadConfig({ ...validEnv, SCHEDULE_MAX_SECONDS: value })).toThrow(
          /SCHEDULE_MAX_SECONDS/,
        );
      },
    );

    it('reads the name of the worker function', () => {
      const config = loadConfig({ ...validEnv, SCHEDULE_WORKER_FUNCTION_NAME: 'worker-fn' });

      expect(config.scheduleWorkerFunctionName).toBe('worker-fn');
    });

    it('fails naming SCHEDULE_WORKER_FUNCTION_NAME when it is empty', () => {
      expect(() => loadConfig({ ...validEnv, SCHEDULE_WORKER_FUNCTION_NAME: '' })).toThrow(
        /SCHEDULE_WORKER_FUNCTION_NAME/,
      );
    });
  });

  describe('schedule engine settings', () => {
    it('defaults to the BACKTRACKING engine and python3', () => {
      const config = loadConfig(validEnv);

      expect(config.scheduleEngine).toBe('BACKTRACKING');
      expect(config.scheduleOrToolsPython).toBe('python3');
    });

    it('reads the ORTOOLS engine and the python executable', () => {
      const config = loadConfig({
        ...validEnv,
        SCHEDULE_ENGINE: 'ORTOOLS',
        SCHEDULE_ORTOOLS_PYTHON: 'solver-ortools/.venv/Scripts/python.exe',
      });

      expect(config.scheduleEngine).toBe('ORTOOLS');
      expect(config.scheduleOrToolsPython).toBe('solver-ortools/.venv/Scripts/python.exe');
    });

    it('locates the Python entry point of the solver, which exists in the repository', () => {
      const { scheduleOrToolsScript } = loadConfig(validEnv);

      expect(existsSync(scheduleOrToolsScript)).toBe(true);
    });

    it.each(['FOO', 'ortools', ''])('fails naming SCHEDULE_ENGINE when it is "%s"', (value) => {
      expect(() => loadConfig({ ...validEnv, SCHEDULE_ENGINE: value })).toThrow(/SCHEDULE_ENGINE/);
    });

    it('reads the name of the OR-Tools Lambda, absent by default', () => {
      expect(loadConfig(validEnv).scheduleOrToolsFunctionName).toBeUndefined();
      expect(
        loadConfig({ ...validEnv, SCHEDULE_ORTOOLS_FUNCTION_NAME: 'ortools-fn' })
          .scheduleOrToolsFunctionName,
      ).toBe('ortools-fn');
    });

    it('fails naming SCHEDULE_ORTOOLS_FUNCTION_NAME when it is empty', () => {
      expect(() => loadConfig({ ...validEnv, SCHEDULE_ORTOOLS_FUNCTION_NAME: '' })).toThrow(
        /SCHEDULE_ORTOOLS_FUNCTION_NAME/,
      );
    });

    it('fails naming SCHEDULE_ORTOOLS_PYTHON when it is empty', () => {
      expect(() => loadConfig({ ...validEnv, SCHEDULE_ORTOOLS_PYTHON: '' })).toThrow(
        /SCHEDULE_ORTOOLS_PYTHON/,
      );
    });
  });

  describe('business date override (E2E only)', () => {
    const productionEnv = {
      ...validEnv,
      NODE_ENV: 'production',
      ORIGIN_VERIFY_SECRET: originVerifySecret,
      RECAPTCHA_V3_SECRET: 'v3-secret-value',
      RECAPTCHA_V2_SECRET: 'v2-secret-value',
    };

    it('is absent by default', () => {
      expect(loadConfig(validEnv).businessDateOverride).toBeUndefined();
    });

    it('is read as a date outside production', () => {
      const config = loadConfig({ ...validEnv, BUSINESS_DATE_OVERRIDE: '2026-11-10' });

      expect(config.businessDateOverride).toBe('2026-11-10');
    });

    it.each(['2026-11-1', 'hoy', '2026-02-30', '2026-13-01', ''])(
      'fails naming BUSINESS_DATE_OVERRIDE with %j',
      (value) => {
        expect(() => loadConfig({ ...validEnv, BUSINESS_DATE_OVERRIDE: value })).toThrow(
          /BUSINESS_DATE_OVERRIDE/,
        );
      },
    );

    it('fails naming BUSINESS_DATE_OVERRIDE in production: it would change the day of every school', () => {
      expect(loadConfig(productionEnv).businessDateOverride).toBeUndefined();
      expect(() => loadConfig({ ...productionEnv, BUSINESS_DATE_OVERRIDE: '2026-11-10' })).toThrow(
        /BUSINESS_DATE_OVERRIDE/,
      );
    });
  });

  describe('origin verification settings', () => {
    const productionEnv = {
      ...validEnv,
      NODE_ENV: 'production',
      RECAPTCHA_V3_SECRET: 'v3-secret-value',
      RECAPTCHA_V2_SECRET: 'v2-secret-value',
    };

    function configError(env: Record<string, string>): ConfigError | undefined {
      try {
        loadConfig(env);
      } catch (e) {
        return e as ConfigError;
      }
      return undefined;
    }

    it('has no origin verification secret in development without ORIGIN_VERIFY_SECRET', () => {
      expect(loadConfig(validEnv).originVerifySecret).toBeUndefined();
    });

    it('exposes the secret when it is defined', () => {
      const config = loadConfig({ ...validEnv, ORIGIN_VERIFY_SECRET: originVerifySecret });

      expect(config.originVerifySecret).toBe(originVerifySecret);
    });

    it('fails naming ORIGIN_VERIFY_SECRET in production without it', () => {
      const error = configError(productionEnv);

      expect(error).toBeInstanceOf(ConfigError);
      expect(error?.invalidVariables).toEqual(['ORIGIN_VERIFY_SECRET']);
    });

    it('accepts production with the secret', () => {
      const config = loadConfig({ ...productionEnv, ORIGIN_VERIFY_SECRET: originVerifySecret });

      expect(config.originVerifySecret).toBe(originVerifySecret);
    });

    it('fails naming ORIGIN_VERIFY_SECRET when it has 31 characters, without its value', () => {
      const short = 'x'.repeat(31);
      const error = configError({ ...validEnv, ORIGIN_VERIFY_SECRET: short });

      expect(error?.invalidVariables).toEqual(['ORIGIN_VERIFY_SECRET']);
      expect(error?.message).not.toContain(short);
    });

    it('accepts a secret of exactly 32 characters', () => {
      expect(
        loadConfig({ ...validEnv, ORIGIN_VERIFY_SECRET: 'x'.repeat(32) }).originVerifySecret,
      ).toHaveLength(32);
    });

    it('fails naming ORIGIN_VERIFY_SECRET when it is empty in production', () => {
      expect(configError({ ...productionEnv, ORIGIN_VERIFY_SECRET: '' })?.invalidVariables).toEqual(
        ['ORIGIN_VERIFY_SECRET'],
      );
    });

    it('documents the secret, commented out, in the .env.example template', () => {
      const template = readFileSync(envExampleUrl, 'utf8');

      expect(template).toMatch(/^# ORIGIN_VERIFY_SECRET=$/m);
    });
  });

  describe('loadConfigOrLog', () => {
    function capturedLogger() {
      const lines: string[] = [];
      const logger = createLogger('info', { write: (line: string) => void lines.push(line) });
      return { logger, lines };
    }

    it('returns what loadConfig returns for a valid environment, without logging', () => {
      const { logger, lines } = capturedLogger();

      expect(loadConfigOrLog(validEnv, logger)).toEqual(loadConfig(validEnv));
      expect(lines).toEqual([]);
    });

    it('writes one fatal JSON line with the invalid variable names and rethrows', () => {
      const { logger, lines } = capturedLogger();
      const env = { ...validEnv, PORT: 'not-a-port', JWT_SECRET: 'too-short-secret-value' };

      expect(() => loadConfigOrLog(env, logger)).toThrow(ConfigError);

      expect(lines).toHaveLength(1);
      const entry = JSON.parse(lines[0] ?? '') as Record<string, unknown>;
      expect(entry).toMatchObject({ level: 'fatal', invalidVariables: ['JWT_SECRET', 'PORT'] });
      expect(lines[0]).not.toContain('not-a-port');
      expect(lines[0]).not.toContain('too-short-secret-value');
    });

    it('rethrows unexpected errors without logging them as configuration errors', () => {
      const { logger, lines } = capturedLogger();

      const brokenEnv = new Proxy(
        {},
        {
          get: () => {
            throw new Error('boom');
          },
        },
      );

      expect(() => loadConfigOrLog(brokenEnv, logger)).toThrow('boom');
      expect(lines).toEqual([]);
    });
  });

  it('documents the attempt settings, commented out with their defaults, in the .env.example template', () => {
    const template = readFileSync(envExampleUrl, 'utf8');

    expect(template).toMatch(/^# TRUST_PROXY_HOPS=0$/m);
    expect(template).toMatch(/^# REGISTRATION_ATTEMPTS_MAX=5$/m);
    expect(template).toMatch(/^# LOGIN_ATTEMPTS_MAX=10$/m);
    expect(template).toMatch(/^# INVITATION_ATTEMPTS_MAX=10$/m);
    expect(template).toMatch(/^# PASSWORD_RESET_ATTEMPTS_MAX=10$/m);
  });

  it('documents the schedule engine settings, commented out with their defaults, in the .env.example template', () => {
    const template = readFileSync(envExampleUrl, 'utf8');

    expect(template).toMatch(/^# SCHEDULE_ENGINE=BACKTRACKING$/m);
    expect(template).toMatch(/^# SCHEDULE_ORTOOLS_PYTHON=python3$/m);
    expect(template).toMatch(/^# SCHEDULE_ORTOOLS_FUNCTION_NAME=$/m);
  });

  it('documents both reCAPTCHA secrets, commented out, in the .env.example template', () => {
    const template = readFileSync(envExampleUrl, 'utf8');

    expect(template).toMatch(/^# RECAPTCHA_V3_SECRET=$/m);
    expect(template).toMatch(/^# RECAPTCHA_V2_SECRET=$/m);
  });

  it('documents the Google Drive variables, commented out, in the .env.example template', () => {
    const template = readFileSync(envExampleUrl, 'utf8');

    expect(template).toMatch(/^# GOOGLE_OAUTH_CLIENT_ID=$/m);
    expect(template).toMatch(/^# GOOGLE_OAUTH_CLIENT_SECRET=$/m);
    expect(template).toMatch(/^# GOOGLE_TOKEN_ENCRYPTION_KEY=$/m);
  });

  it('accepts the versioned .env.example template', () => {
    const template = parseEnv(readFileSync(envExampleUrl, 'utf8'));

    const config = loadConfig(template);

    expect(config.jwtSecret.length).toBeGreaterThanOrEqual(32);
    expect(config.appOrigin).toBe('http://localhost:5173');
  });
});
