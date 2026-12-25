import request from 'supertest';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { AuthenticatedUser } from '../../application/authentication/authenticateRequest.js';
import { DatabaseUnavailable } from '../../application/databaseUnavailable.js';
import { GoogleDriveNotConfigured } from '../../domain/googleDrive/googleErrors.js';
import type { UserRole } from '../../domain/user/user.js';
import { createApp, type AppDependencies } from '../../app.js';
import { createLogger } from '../../infrastructure/logger.js';
import { defaultDependencies } from '../../../test/support/appDoubles.js';

const ACCESS_TOKEN = 'header.payload.signature';
const SCHOOL_ID = 'school-1';
const APP_ORIGIN = 'http://localhost:5173';

function identityWith(role: UserRole): AuthenticatedUser {
  return { userId: 'user-1', schoolId: SCHOOL_ID, role, sessionId: 'session-1' };
}

describe('Google Drive routes', () => {
  let authenticate: Mock<AppDependencies['authenticateRequest']['execute']>;
  let getGoogleDriveConnection: Mock<AppDependencies['getGoogleDriveConnection']['execute']>;
  let startGoogleDriveAuthorization: Mock<
    AppDependencies['startGoogleDriveAuthorization']['execute']
  >;
  let completeGoogleDriveAuthorization: Mock<
    AppDependencies['completeGoogleDriveAuthorization']['execute']
  >;
  let disconnectGoogleDrive: Mock<AppDependencies['disconnectGoogleDrive']['execute']>;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    authenticate = vi
      .fn<AppDependencies['authenticateRequest']['execute']>()
      .mockResolvedValue(identityWith('ADMIN'));
    getGoogleDriveConnection = vi
      .fn<AppDependencies['getGoogleDriveConnection']['execute']>()
      .mockResolvedValue({
        status: 'CONNECTED',
        accountEmail: 'colegio@example.com',
        folder: { id: 'folder-1', name: 'Comedor' },
        connectedAt: new Date('2026-12-25T10:00:00Z'),
      });
    startGoogleDriveAuthorization = vi
      .fn<AppDependencies['startGoogleDriveAuthorization']['execute']>()
      .mockResolvedValue({ authorizationUrl: 'https://accounts.google.com/auth?state=s' });
    completeGoogleDriveAuthorization = vi
      .fn<AppDependencies['completeGoogleDriveAuthorization']['execute']>()
      .mockResolvedValue('connected');
    disconnectGoogleDrive = vi
      .fn<AppDependencies['disconnectGoogleDrive']['execute']>()
      .mockResolvedValue();
    app = createApp({
      ...defaultDependencies,
      authenticateRequest: { execute: authenticate },
      getGoogleDriveConnection: { execute: getGoogleDriveConnection },
      startGoogleDriveAuthorization: { execute: startGoogleDriveAuthorization },
      completeGoogleDriveAuthorization: { execute: completeGoogleDriveAuthorization },
      disconnectGoogleDrive: { execute: disconnectGoogleDrive },
      appOrigin: APP_ORIGIN,
      databasePing: { ping: () => Promise.resolve(true) },
      logger: createLogger('silent'),
    });
  });

  const authorized = (method: 'get' | 'post' | 'delete', path: string) =>
    request(app)[method](path).set('Authorization', `Bearer ${ACCESS_TOKEN}`);

  describe('GET /api/google-drive', () => {
    it('answers the connection of the school of the identity, with the date in ISO 8601', async () => {
      const response = await authorized('get', '/api/google-drive');

      expect(response.status).toBe(200);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.body).toEqual({
        success: true,
        data: {
          connection: {
            status: 'CONNECTED',
            accountEmail: 'colegio@example.com',
            folder: { id: 'folder-1', name: 'Comedor' },
            connectedAt: '2026-12-25T10:00:00.000Z',
          },
        },
      });
      expect(getGoogleDriveConnection).toHaveBeenCalledExactlyOnceWith({
        schoolId: SCHOOL_ID,
        actorId: 'user-1',
      });
    });

    it('answers a null date when there is no connection', async () => {
      getGoogleDriveConnection.mockResolvedValue({
        status: 'DISCONNECTED',
        accountEmail: null,
        folder: null,
        connectedAt: null,
      });

      const response = await authorized('get', '/api/google-drive');

      expect(response.body.data.connection).toEqual({
        status: 'DISCONNECTED',
        accountEmail: null,
        folder: null,
        connectedAt: null,
      });
    });

    it('requires a session', async () => {
      const response = await request(app).get('/api/google-drive');

      expect(response.status).toBe(401);
      expect(getGoogleDriveConnection).not.toHaveBeenCalled();
    });

    it('answers 403 to a MEMBER without calling the use case', async () => {
      authenticate.mockResolvedValue(identityWith('MEMBER'));

      const response = await authorized('get', '/api/google-drive');

      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
      expect(getGoogleDriveConnection).not.toHaveBeenCalled();
    });

    it('answers 503 when the database is unavailable', async () => {
      getGoogleDriveConnection.mockRejectedValue(
        new DatabaseUnavailable(new Error('database down')),
      );

      const response = await authorized('get', '/api/google-drive');

      expect(response.status).toBe(503);
    });
  });

  describe('POST /api/google-drive/authorization', () => {
    it('answers the URL to go to, for the school and the user of the identity', async () => {
      const response = await authorized('post', '/api/google-drive/authorization');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        success: true,
        data: { authorizationUrl: 'https://accounts.google.com/auth?state=s' },
      });
      expect(startGoogleDriveAuthorization).toHaveBeenCalledExactlyOnceWith({
        schoolId: SCHOOL_ID,
        actorId: 'user-1',
      });
    });

    it('answers 409 GOOGLE_DRIVE_NOT_CONFIGURED without credentials in the deployment', async () => {
      startGoogleDriveAuthorization.mockRejectedValue(new GoogleDriveNotConfigured());

      const response = await authorized('post', '/api/google-drive/authorization');

      expect(response.status).toBe(409);
      expect(response.body.error.code).toBe('GOOGLE_DRIVE_NOT_CONFIGURED');
    });

    it('answers 403 to a MEMBER', async () => {
      authenticate.mockResolvedValue(identityWith('MEMBER'));

      const response = await authorized('post', '/api/google-drive/authorization');

      expect(response.status).toBe(403);
      expect(startGoogleDriveAuthorization).not.toHaveBeenCalled();
    });
  });

  describe('DELETE /api/google-drive', () => {
    it('answers 204 without a body', async () => {
      const response = await authorized('delete', '/api/google-drive');

      expect(response.status).toBe(204);
      expect(response.text).toBe('');
      expect(disconnectGoogleDrive).toHaveBeenCalledExactlyOnceWith({
        schoolId: SCHOOL_ID,
        actorId: 'user-1',
      });
    });

    it('answers 403 to a MEMBER', async () => {
      authenticate.mockResolvedValue(identityWith('MEMBER'));

      const response = await authorized('delete', '/api/google-drive');

      expect(response.status).toBe(403);
      expect(disconnectGoogleDrive).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/google-drive/oauth/callback', () => {
    it('is public and always redirects with 303 to the settings page with the result', async () => {
      const response = await request(app).get(
        '/api/google-drive/oauth/callback?state=s&code=c&picked_file_ids=f1&iss=https%3A%2F%2Faccounts.google.com&scope=x',
      );

      expect(response.status).toBe(303);
      expect(response.headers.location).toBe(`${APP_ORIGIN}/configuracion?googleDrive=connected`);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(authenticate).not.toHaveBeenCalled();
      expect(completeGoogleDriveAuthorization).toHaveBeenCalledExactlyOnceWith({
        state: 's',
        code: 'c',
        error: undefined,
        pickedFileIds: 'f1',
      });
    });

    it.each(['noFolder', 'cancelled', 'expired', 'failed'] as const)(
      'redirects with %s',
      async (result) => {
        completeGoogleDriveAuthorization.mockResolvedValue(result);

        const response = await request(app).get(
          '/api/google-drive/oauth/callback?state=s&error=access_denied',
        );

        expect(response.status).toBe(303);
        expect(response.headers.location).toBe(`${APP_ORIGIN}/configuracion?googleDrive=${result}`);
        expect(completeGoogleDriveAuthorization).toHaveBeenCalledWith(
          expect.objectContaining({ error: 'access_denied' }),
        );
      },
    );

    it('redirects with failed, never with JSON, when the use case throws', async () => {
      completeGoogleDriveAuthorization.mockRejectedValue(
        new DatabaseUnavailable(new Error('database down')),
      );

      const response = await request(app).get('/api/google-drive/oauth/callback?state=s&code=c');

      expect(response.status).toBe(303);
      expect(response.headers.location).toBe(`${APP_ORIGIN}/configuracion?googleDrive=failed`);
    });

    it('ignores parameters that are repeated or not text', async () => {
      await request(app).get('/api/google-drive/oauth/callback?state=a&state=b&code[x]=1');

      expect(completeGoogleDriveAuthorization).toHaveBeenCalledWith({
        state: undefined,
        code: undefined,
        error: undefined,
        pickedFileIds: undefined,
      });
    });

    it('puts no data of the account in the redirect', async () => {
      const response = await request(app).get(
        '/api/google-drive/oauth/callback?state=secret-state&code=secret-code',
      );

      expect(response.headers.location).not.toContain('secret');
    });
  });
});
