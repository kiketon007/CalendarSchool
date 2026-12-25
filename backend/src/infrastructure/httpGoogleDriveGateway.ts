import { z } from 'zod';
import {
  type GoogleDriveGateway,
  type GoogleDriveItem,
} from '../application/googleDrive/googleDriveGateway.js';
import { GoogleGrantInvalid, GoogleUnavailable } from '../domain/googleDrive/googleErrors.js';

const AUTHORIZATION_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const DRIVE_URL = 'https://www.googleapis.com/drive/v3';

/** Único permiso que se pide: solo los ficheros y carpetas que la aplicación crea o que el usuario le abre. */
const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const FOLDER_MIME_TYPE = 'application/vnd.google-apps.folder';

/** Tiempo máximo de cada llamada a Google. */
const DEFAULT_TIMEOUT_MS = 10_000;

const tokenResponseSchema = z.object({
  access_token: z.string().min(1).optional(),
  refresh_token: z.string().min(1).optional(),
});
const errorResponseSchema = z.object({ error: z.string().optional() });
const aboutResponseSchema = z.object({
  user: z.object({ emailAddress: z.string().min(1).optional() }).optional(),
});
const fileResponseSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  mimeType: z.string(),
});

export interface HttpGoogleDriveGatewayOptions {
  clientId: string;
  clientSecret: string;
  /** `${APP_ORIGIN}/api/google-drive/oauth/callback`: el mismo que está dado de alta en el cliente OAuth. */
  redirectUri: string;
  /** Para los tests; por defecto, el `fetch` global. */
  fetch?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Adaptador de `GoogleDriveGateway` con `fetch` (sin el paquete `googleapis`, que pesa decenas de MB en la
 * Lambda para seis llamadas). Todo fallo que no es `invalid_grant` se traduce a `GoogleUnavailable` sin
 * incluir en el error el cuerpo de Google, el código ni los tokens.
 */
export class HttpGoogleDriveGateway implements GoogleDriveGateway {
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(private readonly options: HttpGoogleDriveGatewayOptions) {
    this.fetchImpl = options.fetch ?? fetch;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  authorizationUrl(state: string): string {
    const url = new URL(AUTHORIZATION_URL);
    url.search = new URLSearchParams({
      client_id: this.options.clientId,
      redirect_uri: this.options.redirectUri,
      response_type: 'code',
      scope: DRIVE_FILE_SCOPE,
      access_type: 'offline',
      prompt: 'consent',
      trigger_onepick: 'true',
      allow_folder_selection: 'true',
      mimetypes: FOLDER_MIME_TYPE,
      state,
    }).toString();
    return url.toString();
  }

  async exchangeCode(code: string): Promise<{ refreshToken: string; accessToken: string }> {
    const tokens = await this.token({
      code,
      client_id: this.options.clientId,
      client_secret: this.options.clientSecret,
      redirect_uri: this.options.redirectUri,
      grant_type: 'authorization_code',
    });
    if (tokens.refresh_token === undefined || tokens.access_token === undefined) {
      throw new GoogleUnavailable();
    }
    return { refreshToken: tokens.refresh_token, accessToken: tokens.access_token };
  }

  async accessToken(refreshToken: string): Promise<string> {
    const tokens = await this.token({
      refresh_token: refreshToken,
      client_id: this.options.clientId,
      client_secret: this.options.clientSecret,
      grant_type: 'refresh_token',
    });
    if (tokens.access_token === undefined) throw new GoogleUnavailable();
    return tokens.access_token;
  }

  async accountEmail(accessToken: string): Promise<string> {
    const response = await this.send(`${DRIVE_URL}/about?fields=user(emailAddress)`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) throw new GoogleUnavailable();
    const body = aboutResponseSchema.safeParse(await readJson(response));
    if (!body.success || body.data.user?.emailAddress === undefined) throw new GoogleUnavailable();
    return body.data.user.emailAddress;
  }

  async folder(accessToken: string, id: string): Promise<GoogleDriveItem | null> {
    const query = new URLSearchParams({ fields: 'id,name,mimeType', supportsAllDrives: 'true' });
    const response = await this.send(
      `${DRIVE_URL}/files/${encodeURIComponent(id)}?${query.toString()}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    // Una carpeta inexistente o que la aplicación no puede ver no es un fallo de Google.
    if (response.status === 404 || response.status === 403) return null;
    if (!response.ok) throw new GoogleUnavailable();
    const body = fileResponseSchema.safeParse(await readJson(response));
    if (!body.success) throw new GoogleUnavailable();
    return {
      id: body.data.id,
      name: body.data.name,
      isFolder: body.data.mimeType === FOLDER_MIME_TYPE,
    };
  }

  async revoke(refreshToken: string): Promise<void> {
    const response = await this.send(REVOKE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token: refreshToken }),
    });
    // Un token que Google ya no reconoce está revocado: es lo que se quería.
    if (response.status >= 500 || response.status === 429) throw new GoogleUnavailable();
  }

  private async token(form: Record<string, string>): Promise<z.infer<typeof tokenResponseSchema>> {
    const response = await this.send(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(form),
    });
    const payload = await readJson(response);
    if (!response.ok) {
      const error = errorResponseSchema.safeParse(payload);
      if (response.status === 400 && error.success && error.data.error === 'invalid_grant') {
        throw new GoogleGrantInvalid();
      }
      throw new GoogleUnavailable();
    }
    const body = tokenResponseSchema.safeParse(payload);
    if (!body.success) throw new GoogleUnavailable();
    return body.data;
  }

  /** Una llamada con límite de espera; la red y el tiempo agotado se unifican en `GoogleUnavailable`. */
  private async send(url: string, init: RequestInit = {}): Promise<Response> {
    try {
      return await this.fetchImpl(url, { ...init, signal: AbortSignal.timeout(this.timeoutMs) });
    } catch {
      throw new GoogleUnavailable();
    }
  }
}

/** El cuerpo como JSON, o `undefined` si Google no devolvió JSON (cada llamada decide qué hacer). */
async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}
