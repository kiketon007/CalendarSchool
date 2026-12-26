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

/** Un fichero de Drive no existe o la aplicación ya no puede verlo (`404` o `403` de Google). */
export class GoogleFileNotFound extends Error {
  constructor() {
    super('Google no encuentra el fichero');
    this.name = 'GoogleFileNotFound';
  }
}

/** El colegio no tiene la cuenta de Google conectada o no eligió carpeta de destino (`409`). */
export class GoogleDriveNotConnected extends Error {
  constructor() {
    super('El colegio no tiene Google Drive conectado con una carpeta de destino');
    this.name = 'GoogleDriveNotConnected';
  }
}

/** La conexión ya no sirve: está marcada como no válida, no se puede descifrar o Google la rechaza (`409`). */
export class GoogleDriveConnectionInvalid extends Error {
  constructor() {
    super('La conexión con Google ya no es válida');
    this.name = 'GoogleDriveConnectionInvalid';
  }
}

/** La carpeta de destino no existe, está en la papelera o la cuenta ya no tiene acceso (`409`). */
export class GoogleDriveFolderUnavailable extends Error {
  constructor() {
    super('La carpeta de destino de Google Drive ya no está disponible');
    this.name = 'GoogleDriveFolderUnavailable';
  }
}

/** Google falla o tarda más del plazo de la exportación (`503`). */
export class GoogleDriveUnavailable extends Error {
  constructor() {
    super('Google Drive no está disponible');
    this.name = 'GoogleDriveUnavailable';
  }
}
