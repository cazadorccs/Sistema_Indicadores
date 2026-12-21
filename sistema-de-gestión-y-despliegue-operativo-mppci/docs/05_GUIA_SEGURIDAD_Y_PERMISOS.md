# 05 — Guía de Seguridad y Permisos (SGDO-VSCC)

**Documento canónico relacionado:** [SEGURIDAD_ACCESOS.md](SEGURIDAD_ACCESOS.md)  
**Fuentes verificadas:** `backend/middleware/authMiddleware.ts`, `backend/routes/*.ts`, `backend/services/tokenService.ts`, `backend/services/passwordService.ts`, `backend/services/sessionService.ts`, `backend/services/auditService.ts`, `backend/services/enteRoleService.ts`, `tests/security/*`.

---

## 1. Modelo de autorización

El acceso combina tres capas:
1. **`rolSistema`** (7 valores): `SUPER_ADMIN`, `MINISTRO`, `VICEMINISTRO`, `DIRECTOR_GENERAL`, `SALA_OPERATIVA_ENTE`, `ANALISTA_ESTADISTICA`, `AUDITOR_CONTRALOR`.
2. **Roles RACI por ente** (`usuario_asignaciones_ente`): `OPERADOR_ENTE` (R), `COORDINADOR_INDICADORES_ENTE` (C/A), `AUTORIDAD_ENTE` (I), `AUDITOR_ENTE` (C/I).
3. **Permisos por módulo** (`permisos_modulos`) y `nivel_acceso` (`LECTURA`, `CAPTURA_EDICION`, `APROBACION_FIRMA`, `ADMIN_TOTAL`).

La UI oculta acciones, pero **el servidor revalida siempre** contra SQLite.

### 1.1 Matriz resumida de endpoints sensibles

| Endpoint | Autorización real |
|---|---|
| `/api/v1/captura/guardar` | `OPERADOR_ENTE` del ente (o `SUPER_ADMIN`/`VICEMINISTRO` como apoyo); `MINISTRO` bloqueado; ventana de calendario válida |
| `/api/v1/captura/enviar` | `OPERADOR_ENTE` del ente |
| `/api/v1/captura/revisar` | `COORDINADOR_INDICADORES_ENTE` del ente y distinto del autor/envío |
| `/api/v1/consolidados/mensuales` | Rol RACI del ente o lector global (`SUPER_ADMIN`, `MINISTRO`, `VICEMINISTRO`, `DIRECTOR_GENERAL`, `AUDITOR_CONTRALOR`) |
| `/api/v1/consolidados/mensuales/generar|aprobar` | Coordinador del ente o `SUPER_ADMIN`/`VICEMINISTRO` |
| `/api/v1/cortes/cerrar` | `DIRECTOR_GENERAL` o `SUPER_ADMIN` |
| `/api/v1/dashboards/c-level/refrendo-ministerial` | Rol exacto `MINISTRO` (`requireExactRole`); `SUPER_ADMIN` no hereda |
| `/api/v1/audit/events` y `/audit/verify` | `AUDITOR_CONTRALOR`, `MINISTRO` o `SUPER_ADMIN` |
| `/api/v1/admin/*` | `SUPER_ADMIN` (+ CSRF en mutaciones) |

Matriz completa: [SEGURIDAD_ACCESOS.md](SEGURIDAD_ACCESOS.md) §2 y §9.

## 2. Autenticación y sesión

- Contraseñas con `scrypt` (sal aleatoria de 16 bytes, comparación `timingSafeEqual`).
- Tokens de sesión HMAC-SHA256 con `jti`; sesiones persistidas en tabla `sessions` (revocables, expiración y limpieza).
- Transporte principal: cookie `sgdo_session` `HttpOnly`, `SameSite=Strict`; `Secure` controlado por `COOKIE_SECURE` (automático por HTTPS en producción si se omite). El despliegue HTTP de `http://sgdo.mippci.gob.ve` usa `COOKIE_SECURE=false` (ver [ADR-0014](adr/ADR-0014-operacion-http-sin-tls.md)). Clientes Bearer para automatización/pruebas.
- CSRF de doble envío: cookie `sgdo_csrf` + header `X-CSRF-Token` obligatorio en mutaciones autenticadas por cookie.
- El `bound_device_id` es informativo y **no bloquea el login**: un usuario `ENROLADO` puede iniciar sesión con su contraseña desde cualquier equipo o navegador (ver [ADR-0016](adr/ADR-0016-login-sin-dispositivo-y-registro-publico-directo.md)).
- Bloqueo de cuenta tras 5 intentos fallidos.
- `POST /auth/logout` revoca la sesión; cambio de contraseña y re-enrolamiento revocan todas las sesiones del usuario.
- Límite de tasa en login, registro, invitaciones y recuperación (`backend/middleware/rateLimit.ts`).

## 3. Formalización e invitaciones

- Cuentas `PRECARGADO` (precargas existentes y altas directas de `SUPER_ADMIN`) usan invitación de un solo uso almacenada como HMAC-SHA256 con `SERVER_SECRET`, vencimiento 30 días.
- `POST /auth/preload/verify` emite sesión temporal `scope=formalization` de 15 minutos, inutilizable para operar el sistema.
- La formalización exige cédula normalizada (`V-`/`E-`), teléfono y foto; el `bound_device_id` es opcional y no bloquea ingresos posteriores. Rechaza cédulas duplicadas y usuarios ya formalizados.
- Las solicitudes públicas aprobadas (`/admin/registration-requests/approve`) crean una cuenta `ENROLADO` habilitada para iniciar sesión con la contraseña definida en la solicitud; **no** generan código de invitación.
- El alta administrativa directa (`POST /api/v1/admin/users`, solo `SUPER_ADMIN` + CSRF) crea la cuenta `PRECARGADO` con ente, rol, nivel de acceso y permisos validados; genera invitación y admite una contraseña provisional opcional de mínimo 10 caracteres cifrada con scrypt, que debe reemplazarse al formalizar. La acción se audita como `USER_CREATED_BY_ADMIN`.
- La edición administrativa directa (`PUT /api/v1/admin/users/:userId`, solo `SUPER_ADMIN` + CSRF) actualiza datos, ente, rol de sistema, rol RACI, estado, nivel de acceso y permisos en SQLite. Si cambian atributos de seguridad revoca todas las sesiones del usuario editado y registra `USER_UPDATED_BY_ADMIN`; no permite alterar los propios privilegios desde la misma sesión ni dejar el sistema sin un `SUPER_ADMIN` activo.

## 4. Secretos y datos sensibles

- No versionar `.env`, bases SQLite, `server_key.secret`, `backend/data/invitaciones_formalizacion.csv`, `usuarios.md` ni archivos con PII.
- `SESSION_SECRET` debe tener al menos 32 caracteres en producción; si falta, se genera una clave local en `backend/data/server_key.secret`.
- `BOOTSTRAP_ADMIN_PASSWORD` solo aplica al bootstrap del primer `SUPER_ADMIN` y no existe credencial por defecto.
- Las respuestas públicas de usuario (`backend/utils/userDto.ts`) excluyen `password_hash`, `password_salt`, `recovery_code` y tokens internos.

## 5. Endurecimiento de API y cabeceras

- Cabeceras: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Cross-Origin-Resource-Policy: same-origin`; HSTS solo sobre HTTPS (`req.secure`), COOP en producción solo sobre HTTPS y CSP en producción (`backend/app.ts`).
- CORS limitado a `CORS_ORIGINS`; `TRUST_PROXY=false` por defecto para evitar spoofing del limitador.
- Límite JSON 2 MB; sanitización de eventos de auditoría para claves sensibles.
- `requireRoles`, `requireExactRole`, `requireModulePermission` en rutas; middleware de autenticación reutilizado por router.
- **No hay RFC 7807** ni headers HTTP de idempotencia: la idempotencia se garantiza por clave en base de datos (`idempotencyKey` + `UNIQUE`).

## 6. Idempotencia, inmutabilidad y auditoría

- `registros_captura` y `registros_captura_periodica`: unicidad por ente/periodo, versión e idempotencia por hash del payload.
- `captura_historial_estados` y `audit_events`: append-only con triggers que bloquean `UPDATE`/`DELETE`; cadena de hashes verificable.
- `sellos_criptograficos`: inmutables; encadenados con `previous_seal_hash`, 8 KPIs y raíz Merkle RFC 6962.
- `consolidados_mensuales` aprobados y capturas aprobadas: inmutables por triggers.
- Reglas de negocio: cierre de corte exige capturas `APROBADO`; consolidado mensual solo usa fuentes `APROBADO`; separación de funciones capturador ≠ revisor.

## 7. Política de mínimo privilegio

- Asignar roles de sistema solo al personal que los requiere; preferir roles RACI por ente para operación.
- Menos privilegio por defecto: `LECTURA` para consulta; `CAPTURA_EDICION` solo a operadores.
- Revisar periódicamente `usuario_asignaciones_ente` activas y sesiones activas; revocar al egreso.
- `SUPER_ADMIN` no firma como Ministro ni accede a tableros C-Level sin simulación explícita.

## 8. Límites explícitos y brechas

| Brecha | Estado | Tratamiento |
|---|---|---|
| MFA real / Passkeys / biometría / NFC | No implementado | El campo `dobleFactorAuth` es informativo de UI; planificar segundo factor real |
| Firma PKI / certificado ministerial | No implementado | Sellos de integridad y atribución de sesión; no afirmar no repudio PKI |
| Recuperación automática de contraseña | Deshabilitada (`503`) | Reactivar solo con canal OTP institucional seguro |
| Protección ante administrador con acceso directo al archivo SQLite | Limitada | Respaldos controlados, permisos de FS y auditoría externa pendiente |
| CSP y recursos externos (fuentes/teselas) | Deuda air-gapped | Ver `13_PLAN_DE_MEJORAS_Y_HOJA_DE_RUTA_TECNICA.md` |

## 9. Referencias
- [SEGURIDAD_ACCESOS.md](SEGURIDAD_ACCESOS.md) · [03_ESQUEMA_BASE_DATOS_Y_MODELO.md](03_ESQUEMA_BASE_DATOS_Y_MODELO.md) · [06_MANUAL_OPERACIONES_Y_CHECKLIST.md](06_MANUAL_OPERACIONES_Y_CHECKLIST.md) · [ADR-0012](adr/ADR-0012-estructura-raci-multi-usuario-por-ente.md) · [ADR-0013](adr/ADR-0013-periodicidad-diaria-semanal-y-consolidado-mensual.md) · [ADR-0014](adr/ADR-0014-operacion-http-sin-tls.md) · [ADR-0016](adr/ADR-0016-login-sin-dispositivo-y-registro-publico-directo.md)
