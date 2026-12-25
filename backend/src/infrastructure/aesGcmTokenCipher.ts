import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { TokenCipherError, type TokenCipher } from '../application/googleDrive/tokenCipher.js';

const ALGORITHM = 'aes-256-gcm';
const KEY_BYTES = 32;
/** 96 bits: el tamaño de IV que recomienda GCM. */
const IV_BYTES = 12;
const TAG_BYTES = 16;

/**
 * Adaptador de `TokenCipher` con AES-256-GCM de `node:crypto` (US-CONFIG-DRIVE). El resultado es
 * `IV (12) ‖ etiqueta (16) ‖ texto cifrado`; GCM autentica el conjunto, así que un texto manipulado o una
 * clave distinta fallan al descifrar en lugar de devolver basura.
 */
export class AesGcmTokenCipher implements TokenCipher {
  constructor(private readonly key: Buffer) {
    if (key.length !== KEY_BYTES) {
      throw new Error(`La clave de cifrado debe tener ${KEY_BYTES} bytes`);
    }
  }

  encrypt(plaintext: string): Buffer {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.key, iv);
    const body = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), body]);
  }

  decrypt(ciphertext: Buffer): string {
    if (ciphertext.length < IV_BYTES + TAG_BYTES) {
      throw new TokenCipherError();
    }
    try {
      const iv = ciphertext.subarray(0, IV_BYTES);
      const tag = ciphertext.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
      const body = ciphertext.subarray(IV_BYTES + TAG_BYTES);
      const decipher = createDecipheriv(ALGORITHM, this.key, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8');
    } catch {
      throw new TokenCipherError();
    }
  }
}
