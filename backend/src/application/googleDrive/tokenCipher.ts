/** El texto cifrado no se puede descifrar: clave distinta, texto manipulado o formato desconocido. */
export class TokenCipherError extends Error {
  constructor() {
    super('No se pudo descifrar el token guardado');
    this.name = 'TokenCipherError';
  }
}

/**
 * Puerto que cifra el token de renovación de Google antes de guardarlo (US-CONFIG-DRIVE). El resultado es
 * autocontenido (lleva todo lo necesario para descifrarlo salvo la clave) y cifrar el mismo texto dos veces
 * da resultados distintos.
 */
export interface TokenCipher {
  encrypt(plaintext: string): Buffer;

  /** Lanza `TokenCipherError` si no se puede descifrar. */
  decrypt(ciphertext: Buffer): string;
}
