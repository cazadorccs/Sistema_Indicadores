# 09 — Manual de Administración (SGDO-VSCC)

**Fuentes verificadas:** `src/components/UserManagementPanel.tsx`, `backend/routes/auth.routes.ts`, `backend/services/enteRoleService.ts`, `backend/db/sqliteStore.ts`, `docs/SEGURIDAD_ACCESOS.md`.

---

## 1. Perfiles administrativos

| Rol | Facultades reales |
|---|---|
| `SUPER_ADMIN` | Listar usuarios, restablecer contraseña, resetear a `PRECARGADO`, gestionar solicitudes de registro, sesiones activas, asignaciones RACI por ente (`/api/v1/admin/*`). **No** firma como Ministro ni hereda acceso C-Level. |
| `DIRECTOR_GENERAL` | Cierre de cortes (`POST /api/v1/cortes/cerrar`), supervisión y captura de apoyo según permisos. |
| `VICEMINISTRO` | Supervisión, apoyo operativo de captura y generación/aprobación de consolidado mensual. |
| `MINISTRO` | Refrendo ministerial exacto y consulta ejecutiva/auditoría; no captura ni administra usuarios. |
| `COORDINADOR_INDICADORES_ENTE` | Revisa/aprueba capturas de su ente y genera/aprueba consolidado mensual. |
| `AUDITOR_CONTRALOR` / `AUDITOR_ENTE` | Consulta auditoría, historial y verificación de cadena. |

## 2. Gestión de usuarios

La UI **Gestión de Usuarios y Roles Institucionales** (`UserManagementPanel.tsx`) incluye:
- **Directorio:** búsqueda/filtros, badges de rol y enrolamiento, acciones de cambio de contraseña, reset a precargado y **Editar Usuario y Permisos** mediante API administrativa persistente (`PUT /api/v1/admin/users/:userId`). Los cambios de rol, estado, nivel de acceso, ente o permisos se guardan en SQLite, se auditan (`USER_UPDATED_BY_ADMIN`) y revocan las sesiones del usuario editado. Un administrador no puede modificar sus propios privilegios desde su sesión y debe permanecer al menos un `SUPER_ADMIN` activo. Las fotos de perfil con URL inválida se sustituyen por el avatar de iniciales.
- **Nuevo Usuario / Registrar Nuevo Funcionario:** alta administrativa real mediante `POST /api/v1/admin/users` (solo `SUPER_ADMIN` + CSRF). Crea la cuenta en estado `PRECARGADO`, permite elegir ente, rol de sistema, rol RACI, nivel de acceso y permisos por módulo, y opcionalmente asigna una **contraseña provisional** (mínimo 10 caracteres, scrypt). También genera y muestra una sola vez el código de invitación de formalización.
- **Solicitudes de Registro:** aprobar/rechazar solicitudes públicas. El formulario incluye contraseña (mínimo 10 caracteres); al aprobar se crea una cuenta `ENROLADO` habilitada para iniciar sesión, sin código de invitación.
- **Códigos de formalización:** quedan reservados para cuentas `PRECARGADO` (precargas existentes y altas directas de `SUPER_ADMIN`), que sí generan invitación de un solo uso.
- **Asignaciones RACI por Ente:** asignar/revocar `OPERADOR_ENTE`, `COORDINADOR_INDICADORES_ENTE`, `AUTORIDAD_ENTE`, `AUDITOR_ENTE`.
- **Sesiones activas:** listar y revocar sesiones (`/api/v1/admin/sessions/revoke`).
- **Simulador de Rol:** selector por clic para cambiar la vista de rol en la sesión de UI (corregido para no cerrarse por hover).

> **Flujo de contraseñas tras el alta administrativa:** la cuenta nace `PRECARGADO`. Si el administrador asigna una contraseña provisional, el funcionario inicia sesión con su cédula/correo y esa clave; el sistema le exige formalizar (foto y nueva contraseña) antes de operar. Si no la asigna, el funcionario usa el código de invitación en **“Mi cuenta está precargada”** para definir su propia contraseña. La contraseña manual del directorio (`POST /api/v1/admin/users/set-password`, mínimo 10 caracteres) solo aplica a cuentas ya creadas. El login no bloquea por dispositivo.

## 2.1 Portal documental institucional

En el menú lateral **Herramientas y Módulos de Apoyo**, debajo de **Gestión de Usuarios**, el `SUPER_ADMIN` dispone de **Documentación Institucional**:

- Visible y autorizado únicamente para `SUPER_ADMIN` (la UI lo oculta a otros perfiles y el servidor rechaza `/docs/*` y `/api/v1/docs/*` con `401`/`403`).
- **Visor documental integrado (sin iframe):** inicia mostrando la vista nativa del portal institucional (`docs/index.html`); al seleccionar un documento de las tarjetas o del listado lateral, se abre en la disposición de visor (listado + contenido) y el botón **Volver** regresa al portal. Lista desde `GET /api/v1/docs/list` y lee desde `GET /api/v1/docs/file?path=...`; renderiza Markdown de forma segura como elementos React (encabezados, tablas, listas, código, enlaces internos navegables) y muestra YAML/JSON como texto.
- Los enlaces relativos entre documentos `.md` navegan dentro del visor; los diagramas `.html` y el portal se abren en pestaña nueva (`/docs/index.html`). Los archivos `.md`/`.yaml` se sirven como texto plano y los HTML conservan su interactividad.
- El montaje estático `/docs` está protegido en `backend/app.ts` con `authenticateToken` + `requireExactRole('SUPER_ADMIN')`; las rutas `/api/v1/docs/*` tienen el mismo control. El visor incluye búsqueda, agrupación por categoría y botón **Abrir original**.
- `public/sw.js` excluye `/docs` de la caché del Service Worker para evitar que el portal reciba el shell SPA cacheado (caché `sgdo-static-v4`).

## 3. Procedimiento de alta y formalización

1. El funcionario envía solicitud pública (`POST /api/v1/auth/register-request`) con su contraseña, o el `SUPER_ADMIN` lo registra directamente en **Nuevo Usuario** (`POST /api/v1/admin/users`), que crea la cuenta `PRECARGADO`, la invitación y, si se indica, una contraseña provisional.
2. `SUPER_ADMIN` revisa en **Solicitudes de Registro** y aprueba: la cuenta pública queda `ENROLADO` y puede iniciar sesión con la contraseña definida en la solicitud, sin código. En el alta directa se confirma en el directorio.
3. Entregar el código de invitación y/o la contraseña provisional por canal seguro (el código se muestra una sola vez y se anexa a `backend/data/invitaciones_formalizacion.csv`, archivo ignorado por Git).
4. El funcionario de solicitud pública inicia sesión directamente. El de cuenta `PRECARGADO` inicia sesión con la contraseña provisional o selecciona ente y nombre en el login, verifica el código y completa la formalización (cédula, teléfono, foto y nueva contraseña; no requiere vincular dispositivo de forma bloqueante).
5. Asignar los roles RACI por ente que correspondan.

## 4. Procedimiento de asignación RACI por ente

Desde **Asignaciones RACI por Ente**:
1. Seleccionar funcionario, ente y rol RACI.
2. Pulsar **Asignar rol RACI**.
3. Verificar en la tabla de asignaciones vigentes.
4. Para revocar, pulsar **Revocar**. La revocación queda como `activo=0` y no se resucita automáticamente por roles históricos.

**Mínimo operativo por ente:** un `OPERADOR_ENTE` y un `COORDINADOR_INDICADORES_ENTE` distinto para aprobar. Opcional: `AUTORIDAD_ENTE` y `AUDITOR_ENTE`.

## 5. Gestión de sesiones y credenciales

- Revocar sesiones individuales o todas las de un usuario desde `/api/v1/admin/sessions/revoke`.
- Limpiar sesiones expiradas: `POST /api/v1/admin/sessions/cleanup`.
- Cambio manual de contraseña: `POST /api/v1/admin/users/set-password` (revoca todas las sesiones del usuario).
- Reset a `PRECARGADO`: `POST /api/v1/admin/users/reset-status` (revoca sesiones y exige re-enrolamiento).
- Si no hay acceso administrativo: `npm run bootstrap:admin` con control local de la base.
- Recuperación automática deshabilitada; no activar sin canal OTP institucional seguro.

## 6. Seguridad operativa y buenas prácticas

- Aplicar mínimo privilegio; no usar `SUPER_ADMIN` para operación diaria de captura.
- Prohibido compartir credenciales, códigos de invitación o `SESSION_SECRET`.
- No versionar `.env`, bases SQLite ni `usuarios.md`.
- Revisar `GET /api/v1/audit/verify` y sesiones activas periódicamente.
- Mantener respaldos cifrados según `06_MANUAL_OPERACIONES_Y_CHECKLIST.md`.

## 7. Referencias
- [10_MANUAL_DE_USUARIO.md](10_MANUAL_DE_USUARIO.md) · [05_GUIA_SEGURIDAD_Y_PERMISOS.md](05_GUIA_SEGURIDAD_Y_PERMISOS.md) · [SEGURIDAD_ACCESOS.md](SEGURIDAD_ACCESOS.md)
