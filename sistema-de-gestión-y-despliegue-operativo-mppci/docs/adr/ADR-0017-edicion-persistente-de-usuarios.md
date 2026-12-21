# ADR-0017: Edición administrativa persistente de usuarios y validación de fotografía

**Fecha:** 2026-12-21  
**Estado:** Aceptado  
**Contexto institucional:** VSCC / MPPCI — SGDO-VSCC  
**Autores:** Equipo de Arquitectura e Ingeniería de Software  
**Relacionado:** [ADR-0015](ADR-0015-alta-administrativa-de-funcionarios.md), [09_MANUAL_DE_ADMINISTRACION.md](../09_MANUAL_DE_ADMINISTRACION.md), [SEGURIDAD_ACCESOS.md](../SEGURIDAD_ACCESOS.md)

---

## 1. Contexto y problema

Al editar un usuario desde **Gestión de Usuarios y Roles Institucionales** (`UserManagementPanel.tsx`), el guardado solo actualizaba el estado local de React (`setUsers`). No existía un endpoint de actualización, por lo que los cambios de rol de sistema, rol RACI, estado, nivel de acceso, permisos por módulo y datos institucionales no se persistían en SQLite: al recargar volvían los valores anteriores. Además, el directorio renderizaba `user.fotoPerfilUrl` sin validación; una `fotoPerfilUrl` truncada (`data:image/jpeg;bas…`) provocaba `Failed to load resource: net::ERR_INVALID_URL`.

## 2. Decisión

1. Se agrega `PUT /api/v1/admin/users/:userId` (y alias sin versión), protegido con `authenticateToken`, `csrfProtection` y `requireRoles('SUPER_ADMIN')`.
2. `SqliteStore.adminUpdateUser(userId, params, actorId)` valida ente (adscrito o central habilitado), cédula normalizada, correo, teléfono, rol de sistema, rol RACI, estado, nivel de acceso y módulos permitidos, y rechaza duplicados de correo/cédula en otra cuenta.
3. La actualización se guarda en `usuarios_institucionales`. No modifica contraseña ni estado de enrolamiento (se gestionan por endpoints separados).
4. Si cambian atributos de seguridad (`rol_sistema`, `raci_role`, `estado`, `nivel_acceso`, `permisos_modulos` o `ente_adscrito`), se revocan todas las sesiones del usuario editado para que los privilegios anteriores no sigan vigentes en tokens ya emitidos.
5. Se impiden dos bloqueos operativos: un administrador no puede modificar sus propios privilegios/estado desde su sesión, y no se puede degradar/desactivar al último `SUPER_ADMIN` activo.
6. Se auditan las ediciones exitosas como `USER_UPDATED_BY_ADMIN` (campos cambiados, si cambió seguridad y sesiones revocadas) y los rechazos como `USER_UPDATE_BY_ADMIN_REJECTED`.
7. El modal **Editar Usuario y Permisos** llama a la API y actualiza el directorio con la respuesta del servidor.
8. Se crea `src/utils/profileImage.ts` con `isValidProfileImageUrl()`: acepta data URLs `png/jpeg/webp/gif;base64` y URLs `http(s)`; cualquier otro valor muestra el avatar de iniciales y evita el `ERR_INVALID_URL`.

## 3. Alternativas consideradas

| Alternativa | Pros | Contras | Motivo de descarte |
|---|---|---|---|
| Mantener edición en estado local | Sin cambios backend | Los roles no persisten; inaceptable para administración real | Corregido con persistencia |
| Editar directamente SQLite desde UI/script | Rápido | Sin validación, CSRF, auditoría ni revocación de sesiones | Inseguro |
| Permitir autodemoción del administrador | Flexible | Riesgo de bloqueo si es el único `SUPER_ADMIN` | Se restringe autoprotección y último admin |

## 4. Consecuencias

- **Positivas:** los cambios de roles y permisos ahora persisten, se auditan y surten efecto al revocar sesiones; el directorio resiste fotos corruptas sin errores de consola.
- **Negativas / impacto:** cambiar un rol revoca sesiones del usuario editado (debe volver a iniciar sesión). Los roles RACI por ente se siguen gestionando en **Asignaciones RACI por Ente**.
- **Riesgos y mitigaciones:** validación en servidor, CSRF, `SUPER_ADMIN` exacto, impiden autoprivilegio y bloqueo del último administrador; auditoría con `changedFields` sin exponer hashes ni secretos.

## 5. Contratos y compatibilidad

- Nueva ruta `PUT /api/v1/admin/users/{userId}`; sin cambios de esquema SQLite.
- Respuesta `200`: `{ success, message, user: PublicUser, changedFields, securityChanged, revokedSessions }`.
- `400` validación/autoprotección/último admin, `404` usuario inexistente.
- La contraseña permanece en `POST /api/v1/admin/users/set-password`; el reset de enrolamiento permanece en `POST /api/v1/admin/users/reset-status`.

## 6. Verificación

- `tests/security/admin-user-creation.test.ts`: actualización persistente de rol a `SUPER_ADMIN`, permisos `DOCUMENTACION`, revocación de sesiones, auditoría y bloqueo de autoprivilegios.
- `tests/unit/profile-image.test.ts`: acepta data URLs/http válidas y rechaza data URL truncada/esquemas inválidos.
- `npx tsc --noEmit`, `npm test` (169 pruebas / 32 suites), `npm run quality-gate`, `npm run build`, `npm audit --omit=dev --audit-level=high`.

## 7. Rollback

Revertir la ruta `PUT /admin/users/:userId`, el método `adminUpdateUser`, la conexión del modal y la utilidad `profileImage` devuelve el comportamiento anterior (edición local y render directo de foto). No hay migración de datos que revertir.
