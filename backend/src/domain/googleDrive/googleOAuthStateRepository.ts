export interface NewGoogleOAuthState {
  /** UUIDv7. */
  readonly id: string;
  /** SHA-256 del `state` en hexadecimal; nunca el `state`. */
  readonly stateHash: string;
  readonly schoolId: string;
  readonly userId: string;
  readonly expiresAt: Date;
}

/** Quién empezó la autorización a la que pertenece un `state`. */
export interface ConsumedGoogleOAuthState {
  readonly schoolId: string;
  readonly userId: string;
}

/** `state` de un solo uso de las autorizaciones de Google en curso. */
export interface GoogleOAuthStateRepository {
  create(state: NewGoogleOAuthState): Promise<void>;

  /**
   * Consume el `state` en una sola operación atómica: solo si existe, no se ha usado y no ha caducado en
   * `now`. Con dos retornos simultáneos del mismo `state`, solo uno lo consigue; el resto recibe `null`.
   */
  consume(stateHash: string, now: Date): Promise<ConsumedGoogleOAuthState | null>;
}
