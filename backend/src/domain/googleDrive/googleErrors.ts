/** Google rechaza el permiso (`invalid_grant`): el token se revocó o caducó, o el código ya se usó. */
export class GoogleGrantInvalid extends Error {
  constructor() {
    super('Google ya no acepta el permiso concedido');
    this.name = 'GoogleGrantInvalid';
  }
}

/** El despliegue no tiene credenciales de Google: la conexión no está disponible (`409`). */
export class GoogleDriveNotConfigured extends Error {
  constructor() {
    super('La conexión con Google Drive no está configurada en este entorno');
    this.name = 'GoogleDriveNotConfigured';
  }
}

/** Google no responde (red, 5xx o más del límite de espera) o responde con algo inesperado. */
export class GoogleUnavailable extends Error {
  constructor() {
    super('Google no está disponible');
    this.name = 'GoogleUnavailable';
  }
}
