import { describe, expect, it } from 'vitest';
import { connectionStatus, type StoredGoogleDriveConnection } from './connectionStatus.js';

const stored: StoredGoogleDriveConnection = {
  schoolId: '0192f5a0-0000-7000-8000-000000000001',
  accountEmail: 'colegio@example.com',
  folder: { id: 'folder-1', name: 'Comedor' },
  spreadsheetId: null,
  invalidAt: null,
  connectedAt: new Date('2026-12-25T10:00:00Z'),
};

describe('connectionStatus', () => {
  it('is NOT_CONFIGURED without a gateway, whatever is stored', () => {
    expect(connectionStatus({ configured: false, connection: null })).toBe('NOT_CONFIGURED');
    expect(connectionStatus({ configured: false, connection: stored })).toBe('NOT_CONFIGURED');
  });

  it('is DISCONNECTED without a stored connection', () => {
    expect(connectionStatus({ configured: true, connection: null })).toBe('DISCONNECTED');
  });

  it('is INVALID when the connection is marked as invalid', () => {
    expect(
      connectionStatus({
        configured: true,
        connection: { ...stored, invalidAt: new Date('2026-12-26T00:00:00Z') },
      }),
    ).toBe('INVALID');
  });

  it('is CONNECTED otherwise, with or without a folder', () => {
    expect(connectionStatus({ configured: true, connection: stored })).toBe('CONNECTED');
    expect(connectionStatus({ configured: true, connection: { ...stored, folder: null } })).toBe(
      'CONNECTED',
    );
  });
});
