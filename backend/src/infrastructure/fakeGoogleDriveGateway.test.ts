import { describe, expect, it } from 'vitest';
import type { SheetCell } from '../domain/dining/diningDaySheet.js';
import {
  GoogleFileNotFound,
  GoogleGrantInvalid,
  GoogleUnavailable,
} from '../domain/googleDrive/googleErrors.js';
import { FakeGoogleDriveGateway } from './fakeGoogleDriveGateway.js';

const gateway = new FakeGoogleDriveGateway('http://localhost:5173');

describe('FakeGoogleDriveGateway', () => {
  it('points the authorization URL straight to the own callback with a fake code and folder', () => {
    const url = new URL(gateway.authorizationUrl('the-state'));

    expect(url.origin + url.pathname).toBe('http://localhost:5173/api/google-drive/oauth/callback');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      state: 'the-state',
      code: 'fake-code',
      picked_file_ids: 'fake-folder',
    });
  });

  it('exchanges any normal code, and the same email and folder are always found', async () => {
    const { refreshToken } = await gateway.exchangeCode('fake-code');
    const accessToken = await gateway.accessToken(refreshToken);

    await expect(gateway.accountEmail(accessToken)).resolves.toBe('cuenta.falsa@example.com');
    await expect(gateway.folder(accessToken, 'fake-folder')).resolves.toEqual({
      id: 'fake-folder',
      name: 'Carpeta de prueba',
      isFolder: true,
    });
  });

  it('knows a file that is not a folder and nothing else', async () => {
    await expect(gateway.folder('a', 'fake-file')).resolves.toMatchObject({ isFolder: false });
    await expect(gateway.folder('a', 'unknown')).resolves.toBeNull();
  });

  it('fails the exchange with fake-invalid-grant and fake-unavailable', async () => {
    await expect(gateway.exchangeCode('fake-invalid-grant')).rejects.toBeInstanceOf(
      GoogleGrantInvalid,
    );
    await expect(gateway.exchangeCode('fake-unavailable')).rejects.toBeInstanceOf(
      GoogleUnavailable,
    );
  });

  it('connects with fake-revoked but then refuses to renew the token', async () => {
    const { refreshToken } = await gateway.exchangeCode('fake-revoked');

    await expect(gateway.accessToken(refreshToken)).rejects.toBeInstanceOf(GoogleGrantInvalid);
  });

  it('revokes without doing anything', async () => {
    await expect(gateway.revoke('any')).resolves.toBeUndefined();
  });

  describe('spreadsheets', () => {
    const text = (value: string): SheetCell => ({ kind: 'text', value });
    const number = (value: number): SheetCell => ({ kind: 'number', value });
    const empty: SheetCell = { kind: 'empty' };

    it('creates spreadsheets in the fake folder, each with its own id', async () => {
      const own = new FakeGoogleDriveGateway('http://localhost:5173');

      const first = await own.createSpreadsheet('t', {
        title: 'Comedor · A',
        folderId: 'fake-folder',
      });
      const second = await own.createSpreadsheet('t', {
        title: 'Comedor · B',
        folderId: 'fake-folder',
      });

      expect(first).not.toBe(second);
      expect(own.spreadsheets.get(first)).toEqual({
        id: first,
        title: 'Comedor · A',
        folderId: 'fake-folder',
        rows: [],
        trashed: false,
      });
    });

    it('cannot create in a folder it does not know', async () => {
      await expect(
        gateway.createSpreadsheet('t', { title: 'x', folderId: 'unknown' }),
      ).rejects.toBeInstanceOf(GoogleFileNotFound);
    });

    it('keeps what is written, replacing the previous content', async () => {
      const own = new FakeGoogleDriveGateway('http://localhost:5173');
      const id = await own.createSpreadsheet('t', { title: 'x', folderId: 'fake-folder' });

      await own.writeFirstSheet('t', id, [
        [text('a'), number(1)],
        [empty, text('=SUMA(A1)')],
      ]);
      await own.writeFirstSheet('t', id, [[text('b')]]);

      expect(own.spreadsheets.get(id)?.rows).toEqual([[text('b')]]);
    });

    it('fails to write to a spreadsheet that does not exist', async () => {
      await expect(gateway.writeFirstSheet('t', 'unknown', [])).rejects.toBeInstanceOf(
        GoogleFileNotFound,
      );
    });

    it('knows which files are available: the fake folder and the spreadsheets that are not trashed', async () => {
      const own = new FakeGoogleDriveGateway('http://localhost:5173');
      const id = await own.createSpreadsheet('t', { title: 'x', folderId: 'fake-folder' });

      await expect(own.fileState('t', 'fake-folder')).resolves.toBe('AVAILABLE');
      await expect(own.fileState('t', id)).resolves.toBe('AVAILABLE');

      own.trash(id);
      await expect(own.fileState('t', id)).resolves.toBe('MISSING');

      await own.deleteFile('t', id);
      await expect(own.fileState('t', id)).resolves.toBe('MISSING');
      await expect(own.fileState('t', 'unknown')).resolves.toBe('MISSING');
    });

    it('deletes spreadsheets and ignores the ones that do not exist', async () => {
      const own = new FakeGoogleDriveGateway('http://localhost:5173');
      const id = await own.createSpreadsheet('t', { title: 'x', folderId: 'fake-folder' });

      await own.deleteFile('t', id);
      await expect(own.deleteFile('t', id)).resolves.toBeUndefined();

      expect(own.spreadsheets.size).toBe(0);
    });

    it('connects with fake-folder-missing but then reports that folder as missing', async () => {
      await expect(gateway.folder('t', 'fake-folder-missing')).resolves.toMatchObject({
        isFolder: true,
      });
      await expect(gateway.fileState('t', 'fake-folder-missing')).resolves.toBe('MISSING');
    });

    it('connects with fake-folder-unavailable but then every call about it fails', async () => {
      await expect(gateway.folder('t', 'fake-folder-unavailable')).resolves.toMatchObject({
        isFolder: true,
      });
      await expect(gateway.fileState('t', 'fake-folder-unavailable')).rejects.toBeInstanceOf(
        GoogleUnavailable,
      );
    });

    it('is unavailable when the signal of the caller is already aborted', async () => {
      const aborted = AbortSignal.abort();

      await expect(gateway.accessToken('r', aborted)).rejects.toBeInstanceOf(GoogleUnavailable);
      await expect(gateway.fileState('t', 'fake-folder', aborted)).rejects.toBeInstanceOf(
        GoogleUnavailable,
      );
      await expect(
        gateway.createSpreadsheet('t', { title: 'x', folderId: 'fake-folder' }, aborted),
      ).rejects.toBeInstanceOf(GoogleUnavailable);
      await expect(gateway.writeFirstSheet('t', 'x', [], aborted)).rejects.toBeInstanceOf(
        GoogleUnavailable,
      );
      await expect(gateway.deleteFile('t', 'x', aborted)).rejects.toBeInstanceOf(GoogleUnavailable);
    });
  });
});
