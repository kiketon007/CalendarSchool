## Context

`/usuarios` (`frontend/src/pages/UsersPage.tsx`) ofrece hoy cada cambio de un usuario como un botón de su fila, y cada botón llama a un endpoint ya existente:

```
 Fila ACTIVE
 [Hacer miembro] [Dar de baja] [Clase por defecto] [Restablecer] [Revocar]
       │                              │                  │            │
       ▼                              ▼                  ▼            ▼
 PUT /users/{id}/role   PUT /users/{id}/default-class  POST/DELETE .../password-reset
 (usersService.changeRole) (DefaultClassModal)         (GeneratedLinkPanel sobre la tabla)
```

La página ya tiene la guarda por usuario contra el doble clic (`beginAction`/`endAction` con `pendingRef`), la salida común ante un `403` (`leaveForOnboarding`), la recarga ante un `404` (`reloadAfterNotFound`) y la renovación de la sesión cuando el administrador se cambia a sí mismo el rol o la clase. `DefaultClassModal` carga las clases al abrirse (`DefaultClassDialog`, montado solo mientras el modal está abierto) y trata `classNotFound` dentro del diálogo. US-USERS-MODAL reúne todo esto en un modal «Editar». Es un cambio **solo de frontend**: no cambia ningún endpoint, ni `docs/api-spec.yml`, ni el modelo de datos.

## Goals / Non-Goals

**Goals:**
- Un único modal por usuario para el rol, la clase por defecto y el restablecimiento de la contraseña.
- Que un fallo en una de las dos escrituras no deje al administrador sin saber qué se ha guardado.
- Que el enlace de restablecimiento, que solo se muestra una vez, no se pierda por cerrar el modal sin querer.
- Reutilizar los servicios, la carga de clases y `GeneratedLinkPanel` sin cambiar su comportamiento.

**Non-Goals:**
- Una operación atómica de rol y clase en el backend.
- Editar nombre, apellidos o email; mover la baja o la reactivación al modal.

## Decisions

### 1. Dos peticiones, primero la clase y después el rol (sin endpoint nuevo)

«Guardar» envía, solo si difieren, `usersService.setDefaultClass` y después `usersService.changeRole`, en serie.

- **Por qué este orden:** si un administrador se quita su propio rol, cualquier petición posterior sale como `MEMBER` y recibe `403`. Con la clase primero, las dos escrituras son posibles en cualquier caso.
- **Si la clase falla, no se envía el rol:** así el único guardado parcial posible es «clase sí, rol no», un único mensaje que explicar.
- **Reintento:** las dos operaciones son idempotentes en el backend (`200` sin escribir si no cambia nada), pero el modal compara su borrador con el **usuario de la fila ya actualizado** y solo reenvía lo que aún difiere, para no generar peticiones ni eventos de más.
- **Alternativas descartadas:** un `PATCH /api/users/{id}` transaccional (más limpio, pero exige contrato, caso de uso, eventos y tests de backend para una historia de interfaz, y duplica dos endpoints); guardar cada campo por separado en el modal (contradice el «Guardar» único de la historia).

### 2. El borrador vive en el modal; el usuario, en la página

El modal recibe el `SchoolUser` de la fila (la fuente de verdad, que la página sustituye con cada `200`) y guarda solo el borrador (`role` y `classId`). «Guardar» se habilita cuando el borrador difiere del usuario recibido; tras un guardado parcial, el usuario ya trae la clase nueva y el borrador sigue con el rol pendiente, así que el siguiente «Guardar» envía solo el rol sin lógica adicional.

El modal no llama a `replaceUser` ni a `refresh` por su cuenta: avisa a la página con callbacks (`onUserUpdated(user)`, `onGone()`, `onForbidden()`), y la página aplica lo que ya hace hoy (sustituir la fila, renovar la sesión si el usuario es el de la sesión, recargar ante `404`, salir ante `403`). Así se conserva un único sitio para esas reglas.

### 3. El restablecimiento actúa al momento y el enlace vive en el modal

«Restablecer contraseña» y «Revocar restablecimiento» llaman a los servicios de siempre sin tocar el borrador. El enlace generado pasa del estado de la página (`generatedReset`) al estado del modal, y `GeneratedLinkPanel` se monta dentro del cuerpo del modal; deja de pintarse sobre la tabla.

**Bloqueo del cierre (opción c de la exploración):** con el enlace a la vista, el `Modal` de react-bootstrap recibe `backdrop="static"` y `keyboard={false}`, y la «×», «Cancelar» y «Guardar» se deshabilitan; solo «Hecho» (`onDone` del panel) descarta el enlace. Se usa el mismo mecanismo mientras haya una petición en curso, como los modales de borrado. Descartadas: pedir confirmación al cerrar (un segundo diálogo dentro de otro) y avisar sin bloquear (el enlace se perdería sin remedio).

### 4. Rol con radios y ayuda visible

El rol es un `fieldset` con `legend` y dos `Form.Check type="radio"` (`ADMIN`, `MEMBER`): no hay estado ambiguo como con una casilla «Hacer miembro». La ayuda de la clase es un `Form.Text` con `id` propio en el `aria-describedby` del `Form.Select`, sin tooltip ni icono: es accesible con teclado, táctil y lector de pantalla sin interacción.

### 5. Un componente nuevo que absorbe `DefaultClassModal`

`components/EditUserModal.tsx` sustituye a `DefaultClassModal.tsx`, que se elimina con su test. Sigue el mismo patrón: el `Modal` siempre montado y gobernado por `show` (para que react-bootstrap devuelva el foco al botón «Editar») y el contenido en un componente interior que solo existe mientras está abierto, de modo que cada apertura parte del usuario actual, pide las clases una vez y no arrastra avisos ni enlaces. La guarda contra el doble envío es una `ref` síncrona del modal (`busyRef`) con un estado espejo para deshabilitar los botones; la guarda por fila de la página (`pendingRef`) sigue para la baja y la reactivación.

### 6. Avisos dentro del modal

Los errores del modal van en un `role="alert"` dentro del propio modal y el guardado parcial en un `role="status"` («La clase por defecto se ha guardado»), ambos en el cuerpo del modal; el aviso de errores sobre la tabla (`actionError`) queda solo para la baja, la reactivación y el `404`. Los mensajes reutilizan las claves `users.errors.*` y `users.passwordReset.*` que ya existen; las nuevas van en `users.edit.*`.

## Risks / Trade-offs

- [Escrituras no atómicas: puede quedar la clase guardada y el rol no] → Se explica en el modal, la fila refleja lo guardado y «Guardar» reenvía solo lo pendiente.
- [Bloquear el cierre puede parecer que el modal se ha quedado colgado] → «Hecho» está a la vista dentro del panel y la «×» y «Cancelar» se ven deshabilitados, no ocultos.
- [Los E2E que pulsan botones de la fila dejan de funcionar] → Se adaptan en el mismo cambio (`users-management.cy.ts`, `defaultClass.cy.ts`, `password-reset.cy.ts`).
- [Quitarse el propio rol cierra el modal y lleva a `/onboarding` antes de ver el aviso de éxito] → Es el comportamiento actual de la fila; no se muestra aviso.

## Migration Plan

Solo frontend: se despliega con el flujo habitual y no hay datos que migrar. La vuelta atrás es revertir el cambio.
