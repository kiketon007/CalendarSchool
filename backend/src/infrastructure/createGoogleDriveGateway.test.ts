import { describe, expect, it } from 'vitest';
import { createGoogleDriveGateway } from './createGoogleDriveGateway.js';
import { FakeGoogleDriveGateway } from './fakeGoogleDriveGateway.js';
import { HttpGoogleDriveGateway } from './httpGoogleDriveGateway.js';

const googleDrive = {
  clientId: 'client-id',
  clientSecret: 'client-secret',
  encryptionKey: Buffer.alloc(32, 7),
};

describe('createGoogleDriveGateway', () => {
  it('uses the real gateway with the Google variables, in any environment', () => {
    for (const nodeEnv of ['development', 'test', 'production'] as const) {
      expect(
        createGoogleDriveGateway({ googleDrive, nodeEnv, appOrigin: 'https://app.example.com' }),
      ).toBeInstanceOf(HttpGoogleDriveGateway);
    }
  });

  it('points the real gateway to the callback of the own origin', () => {
    const gateway = createGoogleDriveGateway({
      googleDrive,
      nodeEnv: 'production',
      appOrigin: 'https://app.example.com',
    });

    const url = new URL(gateway?.authorizationUrl('s') ?? '');
    expect(url.searchParams.get('redirect_uri')).toBe(
      'https://app.example.com/api/google-drive/oauth/callback',
    );
  });

  it('uses the fake gateway without variables outside production', () => {
    for (const nodeEnv of ['development', 'test'] as const) {
      expect(
        createGoogleDriveGateway({
          googleDrive: undefined,
          nodeEnv,
          appOrigin: 'http://localhost:5173',
        }),
      ).toBeInstanceOf(FakeGoogleDriveGateway);
    }
  });

  it('has no gateway without variables in production', () => {
    expect(
      createGoogleDriveGateway({
        googleDrive: undefined,
        nodeEnv: 'production',
        appOrigin: 'https://app.example.com',
      }),
    ).toBeUndefined();
  });
});
