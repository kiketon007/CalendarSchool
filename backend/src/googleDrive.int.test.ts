import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { TEST_APP_ORIGIN } from '../test/support/appDoubles.js';
import { realApp } from '../test/support/realApp.js';
import { testPrisma } from '../test/support/testPrisma.js';

const PASSWORD = 'Secreta123!';

type RealApp = ReturnType<typeof realApp>;
type App = RealApp['app'];

function cookieOf(response: request.Response): string {
  const [setCookie] = response.headers['set-cookie'] as unknown as string[];
  return (setCookie ?? '').split(';')[0] ?? '';
}

/** Registra un colegio con su administrador y devuelve su access token y el colegio. */
async function adminOf(app: App, schoolName: string, email: string) {
  const registered = await request(app)
    .post('/api/auth/register')
    .send({
      schoolName,
      municipalityCode: '46250',
      firstName: 'José María',
      lastName: 'García-López',
      email,
      password: PASSWORD,
      privacyPolicyAccepted: true,
      captcha: { version: 'v3', token: 'token-provisional' },
    });
  expect(registered.status).toBe(201);
  const data = (registered.body as { data: { school: { id: string } } }).data;
  const refreshed = await request(app)
    .post('/api/auth/refresh')
    .set('Origin', TEST_APP_ORIGIN)
    .set('Cookie', cookieOf(registered));
  expect(refreshed.status).toBe(200);
  const accessToken = (refreshed.body as { data: { session: { accessToken: string } } }).data
    .session.accessToken;
  return { accessToken, schoolId: data.school.id };
}

/** Crea un usuario `MEMBER` del colegio y devuelve su access token. */
async function memberOf(realApps: RealApp, schoolId: string) {
  const member = await testPrisma.user.create({
    data: {
      id: crypto.randomUUID(),
      schoolId,
      email: `miembro.${crypto.randomUUID()}@example.com`,
      passwordHash: '$2b$12$'.padEnd(60, 'x'),
      firstName: 'Miembro',
      lastName: 'Colegio',
      role: 'MEMBER',
      status: 'ACTIVE',
    },
  });
  const refresh = await testPrisma.refreshToken.create({
    data: {
      id: crypto.randomUUID(),
      userId: member.id,
      tokenHash: crypto.randomUUID().replaceAll('-', '').padEnd(64, '0'),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    },
  });
  return realApps.tokenIssuer.issueAccessToken({
    userId: member.id,
    schoolId,
    role: 'MEMBER',
    sessionId: refresh.id,
  });
}

interface ConnectionBody {
  status: string;
  accountEmail: string | null;
  folder: { id: string; name: string } | null;
  connectedAt: string | null;
}

const getConnection = (app: App, accessToken: string) =>
  request(app).get('/api/google-drive').set('Authorization', `Bearer ${accessToken}`);

const connectionOf = (response: request.Response) =>
  (response.body as { data: { connection: ConnectionBody } }).data.connection;

/** Pide la autorización y devuelve la URL de Google (en la pasarela falsa, el retorno propio). */
async function authorizationUrl(app: App, accessToken: string): Promise<URL> {
  const response = await request(app)
    .post('/api/google-drive/authorization')
    .set('Authorization', `Bearer ${accessToken}`);
  expect(response.status).toBe(200);
  return new URL((response.body as { data: { authorizationUrl: string } }).data.authorizationUrl);
}

/** Sigue una URL de retorno como lo haría el navegador y devuelve el resultado de `?googleDrive=`. */
async function followCallback(app: App, url: URL): Promise<string> {
  const response = await request(app).get(url.pathname + url.search);
  expect(response.status).toBe(303);
  const location = new URL(response.headers.location ?? '');
  expect(location.origin + location.pathname).toBe(`${TEST_APP_ORIGIN}/configuracion`);
  return location.searchParams.get('googleDrive') ?? '';
}

/** El mismo retorno con otro código, o sin la carpeta elegida, o con un error de Google. */
function withParams(url: URL, changes: Record<string, string | null>): URL {
  const copy = new URL(url);
  for (const [name, value] of Object.entries(changes)) {
    if (value === null) copy.searchParams.delete(name);
    else copy.searchParams.set(name, value);
  }
  return copy;
}

describe('Google Drive against the test database, with the fake gateway', () => {
  it('connects, queries, changes the folder and disconnects', async () => {
    const realApps = realApp();
    const { app } = realApps;
    const { accessToken } = await adminOf(app, 'CEIP Uno', 'uno@example.com');

    expect(connectionOf(await getConnection(app, accessToken))).toEqual({
      status: 'DISCONNECTED',
      accountEmail: null,
      folder: null,
      connectedAt: null,
    });

    const url = await authorizationUrl(app, accessToken);
    expect(url.origin).toBe(TEST_APP_ORIGIN);
    expect(url.pathname).toBe('/api/google-drive/oauth/callback');
    await expect(followCallback(app, url)).resolves.toBe('connected');

    const connected = connectionOf(await getConnection(app, accessToken));
    expect(connected).toMatchObject({
      status: 'CONNECTED',
      accountEmail: 'cuenta.falsa@example.com',
      folder: { id: 'fake-folder', name: 'Carpeta de prueba' },
    });
    expect(Date.parse(connected.connectedAt ?? '')).not.toBeNaN();

    // Cambiar la carpeta es volver a autorizar: sustituye la conexión sin duplicarla.
    await expect(followCallback(app, await authorizationUrl(app, accessToken))).resolves.toBe(
      'connected',
    );
    await expect(testPrisma.googleDriveConnection.count()).resolves.toBe(1);

    const disconnected = await request(app)
      .delete('/api/google-drive')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(disconnected.status).toBe(204);
    expect(connectionOf(await getConnection(app, accessToken)).status).toBe('DISCONNECTED');
    const again = await request(app)
      .delete('/api/google-drive')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(again.status).toBe(204);
    await expect(testPrisma.googleDriveConnection.count()).resolves.toBe(0);
  });

  it('uses each state once: repeating the callback answers expired and changes nothing', async () => {
    const { app } = realApp();
    const { accessToken } = await adminOf(app, 'CEIP Dos', 'dos@example.com');
    const url = await authorizationUrl(app, accessToken);
    await expect(followCallback(app, url)).resolves.toBe('connected');
    const before = await testPrisma.googleDriveConnection.findFirstOrThrow();

    await expect(followCallback(app, url)).resolves.toBe('expired');

    await expect(testPrisma.googleDriveConnection.findFirstOrThrow()).resolves.toEqual(before);
  });

  it('answers expired to an invented state and to a missing one', async () => {
    const { app } = realApp();

    for (const query of ['?state=inventado&code=fake-code', '?code=fake-code']) {
      const response = await request(app).get(`/api/google-drive/oauth/callback${query}`);
      expect(response.status).toBe(303);
      expect(response.headers.location).toBe(
        `${TEST_APP_ORIGIN}/configuracion?googleDrive=expired`,
      );
    }
    await expect(testPrisma.googleDriveConnection.count()).resolves.toBe(0);
  });

  it('lets only one of two simultaneous returns of the same state connect', async () => {
    const { app } = realApp();
    const { accessToken } = await adminOf(app, 'CEIP Tres', 'tres@example.com');

    for (let round = 0; round < 3; round += 1) {
      const url = await authorizationUrl(app, accessToken);

      const results = await Promise.all([
        followCallback(app, url),
        followCallback(app, url),
        followCallback(app, url),
      ]);

      expect(results.filter((result) => result === 'connected')).toHaveLength(1);
      expect(results.filter((result) => result === 'expired')).toHaveLength(2);
    }
  });

  it('cancelling in Google keeps the previous connection', async () => {
    const { app } = realApp();
    const { accessToken } = await adminOf(app, 'CEIP Cuatro', 'cuatro@example.com');
    await followCallback(app, await authorizationUrl(app, accessToken));
    const before = await testPrisma.googleDriveConnection.findFirstOrThrow();

    const url = await authorizationUrl(app, accessToken);
    await expect(
      followCallback(
        app,
        withParams(url, { code: null, picked_file_ids: null, error: 'access_denied' }),
      ),
    ).resolves.toBe('cancelled');

    await expect(testPrisma.googleDriveConnection.findFirstOrThrow()).resolves.toEqual(before);
  });

  it('connects without folder when none was picked, or the picked item is not a folder', async () => {
    const { app } = realApp();
    const { accessToken } = await adminOf(app, 'CEIP Cinco', 'cinco@example.com');

    const url = await authorizationUrl(app, accessToken);
    await expect(followCallback(app, withParams(url, { picked_file_ids: null }))).resolves.toBe(
      'noFolder',
    );
    expect(connectionOf(await getConnection(app, accessToken))).toMatchObject({
      status: 'CONNECTED',
      folder: null,
    });

    const second = await authorizationUrl(app, accessToken);
    await expect(
      followCallback(app, withParams(second, { picked_file_ids: 'fake-file' })),
    ).resolves.toBe('noFolder');
  });

  it('answers failed and stores nothing when Google rejects the code or does not respond', async () => {
    const { app } = realApp();
    const { accessToken } = await adminOf(app, 'CEIP Seis', 'seis@example.com');

    for (const code of ['fake-invalid-grant', 'fake-unavailable']) {
      const url = await authorizationUrl(app, accessToken);
      await expect(followCallback(app, withParams(url, { code }))).resolves.toBe('failed');
    }

    await expect(testPrisma.googleDriveConnection.count()).resolves.toBe(0);
  });

  it('marks the connection as invalid when Google revokes the permission, and stays invalid', async () => {
    const realApps = realApp();
    const { app } = realApps;
    const { accessToken } = await adminOf(app, 'CEIP Siete', 'siete@example.com');
    const url = await authorizationUrl(app, accessToken);
    await expect(followCallback(app, withParams(url, { code: 'fake-revoked' }))).resolves.toBe(
      'connected',
    );

    expect(connectionOf(await getConnection(app, accessToken)).status).toBe('INVALID');
    expect(connectionOf(await getConnection(app, accessToken))).toEqual({
      status: 'INVALID',
      accountEmail: null,
      folder: null,
      connectedAt: null,
    });
    await expect(testPrisma.googleDriveConnection.findFirstOrThrow()).resolves.toMatchObject({
      invalidAt: expect.any(Date),
    });
    expect(realApps.logOutput()).toContain('GOOGLE_DRIVE_CONNECTION_INVALIDATED');

    // Volver a conectar la deja válida.
    await followCallback(app, await authorizationUrl(app, accessToken));
    expect(connectionOf(await getConnection(app, accessToken)).status).toBe('CONNECTED');
  });

  it('answers expired and stores nothing when the user stopped being an administrator on the way', async () => {
    const { app } = realApp();
    const { accessToken, schoolId } = await adminOf(app, 'CEIP Ocho', 'ocho@example.com');
    const url = await authorizationUrl(app, accessToken);
    await testPrisma.user.updateMany({ where: { schoolId }, data: { role: 'MEMBER' } });

    await expect(followCallback(app, url)).resolves.toBe('expired');

    await expect(testPrisma.googleDriveConnection.count()).resolves.toBe(0);
  });

  it('keeps the connection of each school apart', async () => {
    const { app } = realApp();
    const first = await adminOf(app, 'CEIP Nueve', 'nueve@example.com');
    const second = await adminOf(app, 'CEIP Diez', 'diez@example.com');
    await followCallback(app, await authorizationUrl(app, first.accessToken));

    expect(connectionOf(await getConnection(app, first.accessToken)).status).toBe('CONNECTED');
    expect(connectionOf(await getConnection(app, second.accessToken)).status).toBe('DISCONNECTED');

    const disconnect = await request(app)
      .delete('/api/google-drive')
      .set('Authorization', `Bearer ${second.accessToken}`);
    expect(disconnect.status).toBe(204);
    expect(connectionOf(await getConnection(app, first.accessToken)).status).toBe('CONNECTED');
  });

  it('answers 401 without a session and 403 to a member, and starts nothing', async () => {
    const realApps = realApp();
    const { app } = realApps;
    const { schoolId } = await adminOf(app, 'CEIP Once', 'once@example.com');
    const member = await memberOf(realApps, schoolId);

    for (const [method, path] of [
      ['get', '/api/google-drive'],
      ['post', '/api/google-drive/authorization'],
      ['delete', '/api/google-drive'],
    ] as const) {
      expect((await request(app)[method](path)).status).toBe(401);
      const forbidden = await request(app)[method](path).set('Authorization', `Bearer ${member}`);
      expect(forbidden.status).toBe(403);
    }
    await expect(testPrisma.googleOAuthState.count()).resolves.toBe(0);
  });

  it('stores only the hash of the state', async () => {
    const { app } = realApp();
    const { accessToken } = await adminOf(app, 'CEIP Doce', 'doce@example.com');

    const url = await authorizationUrl(app, accessToken);

    const state = url.searchParams.get('state') ?? '';
    const stored = await testPrisma.googleOAuthState.findFirstOrThrow();
    expect(stored.stateHash).toMatch(/^[0-9a-f]{64}$/);
    expect(stored.stateHash).not.toContain(state);
    expect(stored.usedAt).toBeNull();
    expect(stored.expiresAt.getTime() - stored.createdAt.getTime()).toBeLessThanOrEqual(
      10 * 60 * 1000 + 1000,
    );
  });

  it('never logs the email, the folder, the state, the code or tokens', async () => {
    const realApps = realApp();
    const { app } = realApps;
    const { accessToken } = await adminOf(app, 'CEIP Trece', 'trece@example.com');

    const url = await authorizationUrl(app, accessToken);
    await followCallback(app, url);
    await followCallback(app, url);
    await getConnection(app, accessToken);
    await request(app).delete('/api/google-drive').set('Authorization', `Bearer ${accessToken}`);

    const log = realApps.logOutput();
    expect(log).toContain('GOOGLE_DRIVE_CONNECTED');
    expect(log).toContain('GOOGLE_DRIVE_DISCONNECTED');
    for (const secret of [
      'cuenta.falsa@example.com',
      'Carpeta de prueba',
      'fake-folder',
      'fake-code',
      'fake-refresh-token',
      'fake-access-token',
      url.searchParams.get('state') ?? 'sin-state',
    ]) {
      expect(log).not.toContain(secret);
    }
  });
});
