import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { TokenCipherError } from '../application/googleDrive/tokenCipher.js';
import { AesGcmTokenCipher } from './aesGcmTokenCipher.js';

const key = Buffer.alloc(32, 7);

describe('AesGcmTokenCipher', () => {
  it('decrypts what it encrypted', () => {
    const cipher = new AesGcmTokenCipher(key);

    expect(cipher.decrypt(cipher.encrypt('1//refresh-token-ñ'))).toBe('1//refresh-token-ñ');
  });

  it('does not store the plaintext in the result', () => {
    const encrypted = new AesGcmTokenCipher(key).encrypt('1//refresh-token');

    expect(encrypted.includes(Buffer.from('refresh-token'))).toBe(false);
  });

  it('uses a different IV on every encryption', () => {
    const cipher = new AesGcmTokenCipher(key);

    expect(cipher.encrypt('same text').equals(cipher.encrypt('same text'))).toBe(false);
  });

  it('fails with its own error when the text was tampered with', () => {
    const cipher = new AesGcmTokenCipher(key);
    const encrypted = cipher.encrypt('1//refresh-token');
    encrypted.writeUInt8(encrypted.readUInt8(encrypted.length - 1) ^ 0xff, encrypted.length - 1);

    expect(() => cipher.decrypt(encrypted)).toThrow(TokenCipherError);
  });

  it('fails with its own error when the key is another one', () => {
    const encrypted = new AesGcmTokenCipher(key).encrypt('1//refresh-token');

    expect(() => new AesGcmTokenCipher(randomBytes(32)).decrypt(encrypted)).toThrow(
      TokenCipherError,
    );
  });

  it('fails with its own error when the text is too short', () => {
    expect(() => new AesGcmTokenCipher(key).decrypt(Buffer.from([1, 2, 3]))).toThrow(
      TokenCipherError,
    );
  });

  it('rejects a key that is not 32 bytes', () => {
    expect(() => new AesGcmTokenCipher(Buffer.alloc(16))).toThrow(/32 bytes/);
  });
});
