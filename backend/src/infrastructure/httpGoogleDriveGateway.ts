import { z } from 'zod';
import {
  type GoogleDriveGateway,
  type GoogleDriveItem,
} from '../application/googleDrive/googleDriveGateway.js';
import type { SheetCell } from '../domain/dining/diningDaySheet.js';
import {
  GoogleFileNotFound,
  GoogleGrantInvalid,
  GoogleUnavailable,
} from '../domain/googleDrive/googleErrors.js';

const AUTHORIZATION_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const DRIVE_URL = 'https://www.googleapis.com/drive/v3';
const SHEETS_URL = 'https://sheets.googleapis.com/v4/spreadsheets';

/** Único permiso que se pide: solo los ficheros y carpetas que la aplicación crea o que el usuario le abre. */
const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const FOLDER_MIME_TYPE = 'application/vnd.google-apps.folder';
const SPREADSHEET_MIME_TYPE = 'application/vnd.google-apps.spreadsheet';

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

const fileStateResponseSchema = z.object({ trashed: z.boolean().optional() });
const createdFileResponseSchema = z.object({ id: z.string().min(1) });
const tabsResponseSchema = z.object({
  sheets: z.array(
    z.object({
      properties: z.object({
        sheetId: z.number().int(),
        index: z.number().int(),
        gridProperties: z.object({
          rowCount: z.number().int().positive(),
          columnCount: z.number().int().positive(),
        }),
      }),
    }),
  ),
});
/** Motivos con los que Drive responde `403` cuando solo está saturado, no cuando no deja ver el fichero. */
const RATE_LIMIT_REASON = /ratelimitexceeded|quotaexceeded|dailylimitexceeded/i;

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

  async accessToken(refreshToken: string, signal?: AbortSignal): Promise<string> {
    const tokens = await this.token(
      {
        refresh_token: refreshToken,
        client_id: this.options.clientId,
        client_secret: this.options.clientSecret,
        grant_type: 'refresh_token',
      },
      signal,
    );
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

  async fileState(
    accessToken: string,
    id: string,
    signal?: AbortSignal,
  ): Promise<'AVAILABLE' | 'MISSING'> {
    const query = new URLSearchParams({ fields: 'id,trashed', supportsAllDrives: 'true' });
    const response = await this.send(
      `${DRIVE_URL}/files/${encodeURIComponent(id)}?${query.toString()}`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
      signal,
    );
    if (response.status === 404) return 'MISSING';
    // Un 403 por saturación no dice que el fichero haya desaparecido: dar por perdida una hoja que existe
    // crearía otra.
    if (response.status === 403 && !(await isRateLimited(response))) return 'MISSING';
    if (!response.ok) throw new GoogleUnavailable();
    const body = fileStateResponseSchema.safeParse(await readJson(response));
    if (!body.success || body.data.trashed === undefined) throw new GoogleUnavailable();
    return body.data.trashed ? 'MISSING' : 'AVAILABLE';
  }

  async createSpreadsheet(
    accessToken: string,
    spreadsheet: { title: string; folderId: string },
    signal?: AbortSignal,
  ): Promise<string> {
    const response = await this.send(
      `${DRIVE_URL}/files?supportsAllDrives=true&fields=id`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: spreadsheet.title,
          mimeType: SPREADSHEET_MIME_TYPE,
          parents: [spreadsheet.folderId],
        }),
      },
      signal,
    );
    if (response.status === 404) throw new GoogleFileNotFound();
    if (!response.ok) throw new GoogleUnavailable();
    const body = createdFileResponseSchema.safeParse(await readJson(response));
    if (!body.success) throw new GoogleUnavailable();
    return body.data.id;
  }

  async writeFirstSheet(
    accessToken: string,
    spreadsheetId: string,
    rows: readonly (readonly SheetCell[])[],
    signal?: AbortSignal,
  ): Promise<void> {
    const headers = { Authorization: `Bearer ${accessToken}` };
    const base = `${SHEETS_URL}/${encodeURIComponent(spreadsheetId)}`;

    // El usuario pudo borrar o reordenar pestañas: se escribe en la primera que haya, no en un id fijo.
    const query = new URLSearchParams({
      fields: 'sheets.properties(sheetId,index,gridProperties)',
    });
    const tabsResponse = await this.send(`${base}?${query.toString()}`, { headers }, signal);
    if (tabsResponse.status === 404) throw new GoogleFileNotFound();
    if (!tabsResponse.ok) throw new GoogleUnavailable();
    const tabs = tabsResponseSchema.safeParse(await readJson(tabsResponse));
    if (!tabs.success) throw new GoogleUnavailable();
    const first = tabs.data.sheets
      .map((tab) => tab.properties)
      .sort((a, b) => a.index - b.index)[0];
    if (first === undefined) throw new GoogleUnavailable();

    // Una hoja nueva tiene 1000 filas y 26 columnas: si la tabla es mayor se amplía en el mismo lote.
    const neededRows = rows.length;
    const neededColumns = Math.max(0, ...rows.map((row) => row.length));
    const { rowCount, columnCount } = first.gridProperties;
    const requests: unknown[] = [];
    if (neededRows > rowCount) {
      requests.push({
        appendDimension: {
          sheetId: first.sheetId,
          dimension: 'ROWS',
          length: neededRows - rowCount,
        },
      });
    }
    if (neededColumns > columnCount) {
      requests.push({
        appendDimension: {
          sheetId: first.sheetId,
          dimension: 'COLUMNS',
          length: neededColumns - columnCount,
        },
      });
    }
    // El rango es la pestaña entera: con `userEnteredValue` lo que las filas no cubren queda vacío y los
    // formatos no se tocan.
    requests.push({
      updateCells: {
        range: {
          sheetId: first.sheetId,
          startRowIndex: 0,
          endRowIndex: Math.max(rowCount, neededRows),
          startColumnIndex: 0,
          endColumnIndex: Math.max(columnCount, neededColumns),
        },
        rows: rows.map((row) => ({ values: row.map(toSheetsCell) })),
        fields: 'userEnteredValue',
      },
    });

    const response = await this.send(
      `${base}:batchUpdate`,
      {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ requests }),
      },
      signal,
    );
    if (response.status === 404) throw new GoogleFileNotFound();
    if (!response.ok) throw new GoogleUnavailable();
  }

  async deleteFile(accessToken: string, id: string, signal?: AbortSignal): Promise<void> {
    const response = await this.send(
      `${DRIVE_URL}/files/${encodeURIComponent(id)}?supportsAllDrives=true`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${accessToken}` } },
      signal,
    );
    // Un fichero que ya no existe está borrado: es lo que se quería.
    if (response.status === 404) return;
    if (!response.ok) throw new GoogleUnavailable();
  }

  private async token(
    form: Record<string, string>,
    signal?: AbortSignal,
  ): Promise<z.infer<typeof tokenResponseSchema>> {
    const response = await this.send(
      TOKEN_URL,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(form),
      },
      signal,
    );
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

  /**
   * Una llamada con límite de espera, que se combina con el `signal` del llamante (el plazo conjunto de una
   * exportación); la red y el tiempo agotado se unifican en `GoogleUnavailable`.
   */
  private async send(url: string, init: RequestInit = {}, signal?: AbortSignal): Promise<Response> {
    const own = AbortSignal.timeout(this.timeoutMs);
    try {
      return await this.fetchImpl(url, {
        ...init,
        signal: signal === undefined ? own : AbortSignal.any([own, signal]),
      });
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

/** El valor de una celda para `updateCells`: texto y números literales, y una celda vacía sin valor. */
function toSheetsCell(cell: SheetCell): object {
  switch (cell.kind) {
    case 'text':
      return { userEnteredValue: { stringValue: cell.value } };
    case 'number':
      return { userEnteredValue: { numberValue: cell.value } };
    case 'empty':
      return {};
  }
}

/** Si un `403` de Drive es una saturación o una cuota agotada (y no un fichero que ya no se puede ver). */
async function isRateLimited(response: Response): Promise<boolean> {
  const body = await readJson(response);
  if (typeof body !== 'object' || body === null) return false;
  return RATE_LIMIT_REASON.test(JSON.stringify(body));
}
