import type { UserRole, UserStatus } from './user.js';

/** Estados con los que un usuario aparece en la lista del colegio: los eliminados no se muestran. */
export type SchoolUserStatus = Exclude<UserStatus, 'DELETED'>;

/** Clase por defecto de un usuario, con el nombre actual de la clase y de su curso. */
export interface SchoolUserDefaultClass {
  readonly id: string;
  readonly name: string;
  readonly courseName: string;
}

/** Vista de un usuario para la lista de su colegio: nunca incluye el hash de la contraseña ni el consentimiento. */
export interface SchoolUser {
  readonly id: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly email: string;
  readonly role: UserRole;
  readonly status: SchoolUserStatus;
  /** Tiene un enlace de restablecimiento de contraseña pendiente (no usado, no revocado y no caducado). */
  readonly passwordResetPending: boolean;
  /** Clase que `/comedor` le muestra elegida al pasar lista (US-COMEDOR-8), o `null` si no tiene. */
  readonly defaultClass: SchoolUserDefaultClass | null;
  /** Fecha de alta. */
  readonly createdAt: Date;
}
