# 06 — Manual de Operaciones y Checklist (SGDO-VSCC)

**Fuentes verificadas:** `package.json`, `scripts/run_tests.js`, `scripts/quality_gate.js`, `scripts/start_prod.mjs`, `server.ts`, `backend/app.ts`, `docs/SEGURIDAD_ACCESOS.md`, `docs/adr/ADR-0012`, `docs/adr/ADR-0013`.

---

## 1. Checklist de go-live

- [ ] `node --version` ≥ 22.5 (módulo `node:sqlite`); `npm --version` ≥ 10.
- [ ] `npm install` completado.
- [ ] `.env` definido localmente a partir de `.env.example` (nunca versionado):
  - [ ] `SESSION_SECRET` ≥ 32 caracteres gestionado fuera del repositorio.
  - [ ] `BOOTSTRAP_ADMIN_PASSWORD` solo si la base es nueva o se requiere bootstrap administrativo.
  - [ ] `CORS_ORIGINS` con dominios institucionales exactos.
  - [ ] `TRUST_PROXY=true` solo detrás de proxy institucional controlado.
- [ ] Permisos de sistema de archivos restringidos sobre `backend/data/` (base SQLite, `server_key.secret`, invitaciones).
- [ ] `npx tsc --noEmit` sin errores.
- [ ] `npm test` 100% PASS con base temporal aislada.
- [ ] `npm run quality-gate` aprobado.
- [ ] `npm run build` correcto.
- [ ] `npm audit --omit=dev --audit-level=high` sin vulnerabilidades altas/críticas.
- [ ] Proxy inverso institucional configurado en producción (por decisión vigente, nginx solo HTTP en el puerto 80 para `http://sgdo.mippci.gob.ve`, sin TLS; ver [ADR-0014](adr/ADR-0014-operacion-http-sin-tls.md) y `COOKIE_SECURE=false`).
- [ ] Respaldos programados y probados (ver §2).
- [ ] Administrador con rol `SUPER_ADMIN` formalizado y sin credenciales por defecto.
- [ ] Coordinadores `COORDINADOR_INDICADORES_ENTE` asignados por ente para habilitar aprobación de capturas.
- [ ] Verificación de salud: `GET /api/v1/health` → `status: ok`.
- [ ] Verificación funcional: login, permisos denegados, captura diaria/semanal, aprobación RACI, consolidado mensual y refrendo.

## 2. Procedimiento estándar de respaldo y restauración

El sistema usa SQLite local en `backend/data/sgdo_soberano.db` en modo WAL (archivos `-wal` y `-shm` asociados). En producción usar `deploy/scripts/backup_db.sh` (copia consistente con API de backup SQLite y verificación `PRAGMA integrity_check`).

**Respaldo (procedimiento manual recomendado):**
1. Notificar ventana de mantenimiento y detener el servidor (`Ctrl+C` o cierre del proceso `node`/`tsx`).
2. Copiar `backend/data/sgdo_soberano.db` (y, si existen, `-wal` y `-shm`) a un medio cifrado institucional con fecha/hora en el nombre.
3. Registrar hash SHA-256 de la copia (`Get-FileHash -Algorithm SHA256`).
4. Reiniciar el servidor y verificar `/api/v1/health`.

**Restauración:**
1. Detener el servidor.
2. Conservar la base actual como respaldo previo.
3. Restaurar el archivo respaldado en `backend/data/sgdo_soberano.db` y eliminar `-wal`/`-shm` obsoletos solo si corresponde al mismo punto de restauración.
4. Iniciar y verificar `/api/v1/health`, login y `GET /api/v1/audit/verify`.

> TBD: automatizar respaldo con script institucional y política de retención formal.

## 3. Despliegue y rollback

**Desarrollo local:** `npm run dev` (`tsx server.ts`, puerto `PORT`, por defecto 3000).  
**Producción local:** `npm run build` y luego `npm run start` (`scripts/start_prod.mjs`).  
**Destino productivo:** servidor `192.168.1.210`, dominio `http://sgdo.mippci.gob.ve` (nginx solo HTTP en puerto 80 + systemd, app en `/opt/sgdo-vscc`, escucha interna `127.0.0.1:3000`). Configuración y migración en [deploy/README.md](../deploy/README.md). Por decisión vigente **no hay TLS ni redirección a HTTPS** y las cookies se emiten sin `Secure` (`COOKIE_SECURE=false`) para operar por HTTP; riesgo aceptado y mitigaciones en [ADR-0014](adr/ADR-0014-operacion-http-sin-tls.md).

**Rollback de aplicación:**
1. Identificar commit estable previo en Git.
2. Detener el servicio.
3. `git checkout <commit-estable>` o `git revert <commit>` según política.
4. `npm install` si cambian dependencias, `npm run build`, iniciar servicio y validar salud.
5. Las migraciones son aditivas y se aplican al iniciar; no hay script de reversión de esquema. Si se requiere rollback de datos, restaurar respaldo previo (ver §2).

## 4. Procedimientos operativos estándar

### 4.1 Captura y revisión RACI
1. Operador del ente (`OPERADOR_ENTE`) ingresa y guarda borrador en la ventana permitida:
   - Diaria: fecha actual hasta 23:59.
   - Semanal: viernes hasta 23:59.
   - Mensual directa: último viernes del mes hasta 23:59.
2. Operador envía a revisión (`EN_REVISION`).
3. Coordinador del ente (`COORDINADOR_INDICADORES_ENTE`) aprueba u observa con comentario. Si observa, el operador corrige (`CORREGIDO`) y reenvía.
4. La captura `APROBADO` es carga definitiva e inmutable.

### 4.2 Cierre de corte semanal y refrendo
1. Verificar que todas las capturas del corte estén `APROBADO` (el cierre devuelve `409` si hay pendientes).
2. `DIRECTOR_GENERAL`/`SUPER_ADMIN` ejecuta `POST /api/v1/cortes/cerrar`.
3. `MINISTRO` ejecuta el refrendo ministerial; se genera sello encadenado con Merkle RFC 6962.
4. Consultar `GET /api/v1/audit/verify` y verificación de cadena de sellos.

### 4.3 Consolidado mensual
1. En la pestaña Mensual, el coordinador genera instantánea (`POST /api/v1/consolidados/mensuales/generar`).
2. Revisar advertencias por semanas/días/indicadores faltantes; no bloquean la generación.
3. Aprobar (`POST /api/v1/consolidados/mensuales/aprobar`); la instantánea aprobada es inmutable.
4. La vista es siempre de solo lectura.

### 4.4 Gestión de usuarios
- Revisar solicitudes de registro pendientes y aprobar/rechazar en Gestión de Usuarios. Al aprobar, la cuenta queda habilitada con la contraseña definida en la solicitud, sin código de formalización.
- Entregar código de invitación por canal seguro y de un solo uso solo para cuentas `PRECARGADO` (precargas existentes y altas directas de `SUPER_ADMIN`).
- Asignar o revocar roles RACI por ente; revocar sesiones activas ante sospecha.
- El login no bloquea por dispositivo; restablecimiento de contraseña solo por procedimiento administrativo (`SUPER_ADMIN` + revocación de sesiones) o bootstrap controlado.

## 5. Contingencias

| Contingencia | Acción inmediata |
|---|---|
| Cuenta bloqueada por intentos fallidos | Verificar identidad y restablecer por administrador (`/admin/users/set-password` o procedimiento de re-enrolamiento) |
| Sesión comprometida | Revocar sesión/usuario en `/api/v1/admin/sessions/revoke` y cambiar contraseña |
| Base corrupta o error de arranque SQLite | Detener, preservar archivos, restaurar respaldo verificado y revisar permisos |
| Captura en estado incorrecto | No editar SQLite manualmente; usar flujo RACI/observación y revisar `captura_historial_estados` |
| Pérdida de `SESSION_SECRET` | Definir nueva clave institucional; esto invalida sesiones/tokens emitidos previamente (re-login) |
| Intento de acceso no autorizado | Revisar `audit_events`, roles y sesiones; aplicar mínimo privilegio |
| Cable/energía en puesto local | El borrador offline queda en IndexedDB; recuperar conectividad y sincronizar |

## 6. Referencias
- [SEGURIDAD_ACCESOS.md](SEGURIDAD_ACCESOS.md) · [05_GUIA_SEGURIDAD_Y_PERMISOS.md](05_GUIA_SEGURIDAD_Y_PERMISOS.md) · [08_MANUAL_DEL_SISTEMA.md](08_MANUAL_DEL_SISTEMA.md) · [09_MANUAL_DE_ADMINISTRACION.md](09_MANUAL_DE_ADMINISTRACION.md)
