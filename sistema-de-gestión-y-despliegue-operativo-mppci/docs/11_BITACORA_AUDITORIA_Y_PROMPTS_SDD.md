# 11 — Bitácora de Auditoría, Prompts SDD y Evidencia (SGDO-VSCC)

**Fecha:** 2026-12-18  
**Referencia de repositorio:** rama `main`; últimos cambios funcionales en commits `e776a6b` y `dd1110a`.

---

## 1. Contexto de auditoría

- Auditoría técnica histórica: [AUDITORIA_TECNICA_SGDO_VSCC.md](AUDITORIA_TECNICA_SGDO_VSCC.md).
- Reglas de trabajo: [OPTIMIZACION_FLUJOS_TRABAJO.md](OPTIMIZACION_FLUJOS_TRABAJO.md) y `AGENTS.md`.
- Alcance de esta bitácora: documentación del sistema, cambios recientes RACI/periodicidad, corrección de selector de rol y verificación de corpus.

## 2. Prompts maestros utilizados

### 2.1 Prompt de gobernanza documental
Se aplicó el prompt maestro mejorado (ver [INVENTARIO_PROMPTS_CLAVE.md](INVENTARIO_PROMPTS_CLAVE.md)) con estas reglas:
- No inventar funcionalidades; usar TBD cuando no exista evidencia.
- Preservar documentos canónicos existentes sin duplicar diccionario/seguridad.
- Excluir secretos, bases SQLite, `usuarios.md` y PII.
- Verificar enlaces, JSON, OpenAPI, cobertura de tablas y comandos reales.

### 2.2 Prompts funcionales recientes
- **RACI multi-usuario por ente:** roles `OPERADOR_ENTE`, `COORDINADOR_INDICADORES_ENTE`, `AUTORIDAD_ENTE`, `AUDITOR_ENTE`; separación de funciones; inmutabilidad.
- **Periodicidad:** diaria hasta 23:59, semanal solo viernes, mensual directa último viernes; consolidado mensual de solo lectura con advertencias y métodos de agregación.
- **UI:** selector “Simular Rol” del módulo de usuarios corregido de hover a clic para evitar cierre prematuro.

## 3. Matriz de cambios y correcciones

| Cambio | Evidencia | Documento |
|---|---|---|
| Migración `006` RACI + historial | `backend/db/database.ts`, `backend/services/enteRoleService.ts` | [ADR-0012](adr/ADR-0012-estructura-raci-multi-usuario-por-ente.md), [SEGURIDAD_ACCESOS.md](SEGURIDAD_ACCESOS.md) §9 |
| Flujo de captura/aprobación por ente | `backend/routes/captura.routes.ts`, `CapturaWorkflowPanel.tsx` | [02_ARQUITECTURA_Y_FLUJO_USUARIO.md](02_ARQUITECTURA_Y_FLUJO_USUARIO.md), [10_MANUAL_DE_USUARIO.md](10_MANUAL_DE_USUARIO.md) |
| Migración `007` periodicidad + consolidado mensual | `backend/services/periodCalendarService.ts`, `monthlyConsolidationService.ts`, `consolidados.routes.ts` | [ADR-0013](adr/ADR-0013-periodicidad-diaria-semanal-y-consolidado-mensual.md) |
| Corrección de montaje de middleware por prefijo | `backend/app.ts`, `backend/routes/audit.routes.ts`, `cortes.routes.ts` | [02_ARQUITECTURA_Y_FLUJO_USUARIO.md](02_ARQUITECTURA_Y_FLUJO_USUARIO.md) |
| Selector “Simular Rol” por clic | `src/components/UserManagementPanel.tsx` (commit `dd1110a`) | [12_SEPARACION_ROLES_Y_SIMPLIFICACION_UI.md](12_SEPARACION_ROLES_Y_SIMPLIFICACION_UI.md) |
| Corpus documental y portal | `docs/`, `docs/index.html`, `docs/openapi.yaml`, `docs/diagrams/` | [INDICE_DOCUMENTACION.md](INDICE_DOCUMENTACION.md) |
| Operación HTTP sin TLS en `sgdo.mippci.gob.ve` | `backend/config/env.ts`, `backend/utils/cookies.ts`, `backend/app.ts`, `deploy/`, `tests/security/cookie-csrf.test.ts` | [ADR-0014](adr/ADR-0014-operacion-http-sin-tls.md), [deploy/README.md](../deploy/README.md) |
| Alta administrativa real de funcionarios | `POST /api/v1/admin/users`, `SqliteStore.adminCreatePreloadedUser`, `UserManagementPanel.tsx`, `tests/security/admin-user-creation.test.ts` | [ADR-0015](adr/ADR-0015-alta-administrativa-de-funcionarios.md), [09_MANUAL_DE_ADMINISTRACION.md](09_MANUAL_DE_ADMINISTRACION.md) |
| Login sin bloqueo por dispositivo y registro público directo | `backend/routes/auth.routes.ts`, `backend/db/sqliteStore.ts`, `backend/db/database.ts` (migración `008`), `RegistrationRequestModal.tsx`, `tests/security/login-without-device-binding.test.ts`, `tests/security/registration-requests.test.ts` | [ADR-0016](adr/ADR-0016-login-sin-dispositivo-y-registro-publico-directo.md), [SEGURIDAD_ACCESOS.md](SEGURIDAD_ACCESOS.md) |
| Edición persistente de usuarios y validación de foto | `PUT /api/v1/admin/users/:userId`, `SqliteStore.adminUpdateUser`, `UserManagementPanel.tsx`, `src/utils/profileImage.ts`, `tests/security/admin-user-creation.test.ts`, `tests/unit/profile-image.test.ts` | [ADR-0017](adr/ADR-0017-edicion-persistente-de-usuarios.md), [09_MANUAL_DE_ADMINISTRACION.md](09_MANUAL_DE_ADMINISTRACION.md) |

## 4. Evidencia de pruebas ejecutadas

| Verificación | Resultado | Fecha |
|---|---|---|
| `npx tsc --noEmit` | Sin errores | 2026-12-18 |
| `npm test` | 147 pruebas / 28 suites, 0 fallos (100% PASS) | 2026-12-18 |
| `npm run quality-gate` | Aprobado (tipos, pruebas, aislamiento, dependencias, corpus) | 2026-12-18 |
| `npm run build` | Build frontend + `dist/server.cjs` correcto | 2026-12-18 |
| `npm audit --omit=dev --audit-level=high` | Sin vulnerabilidades altas/críticas; 5 moderadas preexistentes | 2026-12-18 |
| Verificación documental | Enlaces internos, JSON de diagramas, YAML OpenAPI, cobertura de tablas y ausencia de secretos (ver `ACEPTACION_ENTREGA.md`) | 2026-12-18 |
| `npx tsc --noEmit` | Sin errores | 2026-12-21 |
| `npm test` | 154 pruebas / 29 suites, 0 fallos (100% PASS) | 2026-12-21 |
| `npm run quality-gate` | Aprobado (incluye pruebas de cookies/CSRF HTTP sin `Secure`) | 2026-12-21 |
| `npm run build` | Build frontend + `dist/server.cjs` correcto | 2026-12-21 |
| `npm audit --omit=dev --audit-level=high` | Sin vulnerabilidades altas/críticas; 5 moderadas preexistentes | 2026-12-21 |
| `npx tsc --noEmit` | Sin errores | 2026-12-21 |
| `npm test` | 159 pruebas / 30 suites, 0 fallos (100% PASS) | 2026-12-21 |
| `npm run quality-gate` | Aprobado (incluye alta administrativa de funcionarios) | 2026-12-21 |
| `npm run build` | Build frontend + `dist/server.cjs` correcto | 2026-12-21 |
| `npm audit --omit=dev --audit-level=high` | Sin vulnerabilidades altas/críticas; 5 moderadas preexistentes | 2026-12-21 |
| `npx tsc --noEmit` | Sin errores | 2026-12-21 |
| `npm test` | 165 pruebas / 31 suites, 0 fallos (100% PASS) | 2026-12-21 |
| `npm run quality-gate` | Aprobado (login sin dispositivo y registro público directo) | 2026-12-21 |
| `npm run build` | Build frontend + `dist/server.cjs` correcto | 2026-12-21 |
| `npm audit --omit=dev --audit-level=high` | Sin vulnerabilidades altas/críticas; 5 moderadas preexistentes | 2026-12-21 |
| `npx tsc --noEmit` | Sin errores | 2026-12-21 |
| `npm test` | 169 pruebas / 32 suites, 0 fallos (100% PASS) | 2026-12-21 |
| `npm run quality-gate` | Aprobado (edición persistente de usuarios y validación de foto) | 2026-12-21 |
| `npm run build` | Build frontend + `dist/server.cjs` correcto | 2026-12-21 |
| `npm audit --omit=dev --audit-level=high` | Sin vulnerabilidades altas/críticas; 5 moderadas preexistentes | 2026-12-21 |

## 5. Prompts de seguridad y gobernanza reutilizables

- **Seguridad:** “No afirmes controles no implementados; verifica middleware, rutas, pruebas y esquema. Declara límites de inmutabilidad y ausencia de PKI/MFA real.”
- **Datos:** “Cruza cada tabla de `database.ts` con el diccionario y los diagramas ERD; si falta una tabla, repórtala.”
- **Operación:** “Ejecuta las puertas reales: `tsc`, `npm test`, `quality-gate`, `build`, `audit`; no sustituyas por opiniones.”
- **UI:** “Verifica accesibilidad WCAG 2.2 AA, foco, teclado, modales y ausencia de recursos externos obligatorios.”

## 6. Directrices para futuras iteraciones asistidas por IA

1. Leer `AGENTS.md` y `docs/OPTIMIZACION_FLUJOS_TRABAJO.md` antes de planificar.
2. Cargar solo Skills disponibles; registrar cuáles se usaron y evidencia.
3. No mezclar refactor cosmético con cambios de seguridad.
4. Actualizar documentación y ADR cuando cambie el diseño.
5. Ejecutar las puertas de calidad antes de declarar terminado.
6. No hacer commit/push sin solicitud explícita.

## 7. Referencias
- [ACEPTACION_ENTREGA.md](ACEPTACION_ENTREGA.md) · [TAREAS_IMPLEMENTACION.md](TAREAS_IMPLEMENTACION.md) · [AUDITORIA_TECNICA_SGDO_VSCC.md](AUDITORIA_TECNICA_SGDO_VSCC.md)

## 8. Migración de diagramas interactivos a Archify (2026-12-18)

| Diagrama | Tipo Archify | Calidad | Estado finalize |
|---|---|---|---|
| `arquitectura-general` | `architecture` | showcase | PASS |
| `c4-contenedores` | `architecture` | showcase | PASS |
| `flujo-principal` | `workflow` | showcase | PASS |
| `ciclo-vida-dato` | `lifecycle` | showcase | PASS |
| `recorrido-usuario` | `sequence` | showcase | PASS |
| `modelo-conceptual-erd` | `erd` | standard | PASS |
| `modelo-logico-erd` | `erd` | standard | PASS |
| `modelo-datos-erd` | `erd` | standard | PASS |
| `distribucion-offline-pwa` | `dataflow` | standard | PASS |

- Evidencia: `archify validate` y `archify finalize --json` con gates `validate`, `deliver`, `check` y `browser-check` en `pass` para los 9 diagramas.
- Los JSON de `docs/diagrams/` son ahora especificaciones nativas Archify; los HTML son artefactos autocontenidos del visor Archify.
- Se mantienen los mismos nombres de archivo para conservar los enlaces del portal y del visor documental.
- Nota de actualización Archify: el entorno reportó versión instalada 3.3.4 y disponible 3.3.5; no se actualizó automáticamente.

## 9. Operación HTTP sin TLS (2026-12-21)

- **Decisión:** [ADR-0014](adr/ADR-0014-operacion-http-sin-tls.md) — servidor `192.168.1.210`, dominio `http://sgdo.mippci.gob.ve`, nginx solo puerto 80 sin certificado ni redirección a HTTPS.
- **Implementación:** `COOKIE_SECURE` en `backend/config/env.ts`; `shouldUseSecureCookies()` en `backend/utils/cookies.ts`; HSTS solo sobre `req.secure` y COOP omitido en producción HTTP en `backend/app.ts`; `deploy/nginx`, `deploy/env/production.env.example`, `deploy/scripts/install_server.sh` y `deploy/README.md` actualizados.
- **Pruebas:** `tests/security/cookie-csrf.test.ts` verifica cookies sin `Secure` en HTTP, `COOKIE_SECURE=false` con precedencia explícita, modo automático por protocolo y ausencia de `Strict-Transport-Security`.
- **Skills cargadas para la revisión:** `best-practices` y `web-quality-audit`.
- **Riesgo aceptado:** sin TLS, credenciales y cookies viajan en claro; requiere red institucional segmentada/VPN y firewall. Al habilitar TLS, cambiar `COOKIE_SECURE` a `true` y restaurar el vhost 443.

## 10. Alta administrativa de funcionarios (2026-12-21)

- **Problema corregido:** el modal “Registrar Nuevo Funcionario” solo modificaba estado local de React; los usuarios no persistían y la asignación de contraseña respondía “Funcionario no encontrado”. Además no había campo de contraseña y el botón manual se habilitaba con 6 caracteres aunque la API exige 10.
- **Implementación:** `POST /api/v1/admin/users` (SUPER_ADMIN + CSRF), `SqliteStore.adminCreatePreloadedUser` con validación de ente/rol/permisos, invitación HMAC y contraseña provisional scrypt opcional; modal conectado a la API y campo de contraseña provisional; modal de contraseña manual con mínimo 10 caracteres; auditoría `USER_CREATED_BY_ADMIN`.
- **Pruebas:** `tests/security/admin-user-creation.test.ts` (creación, invitación, scrypt, duplicados, solicitudes pendientes, validaciones, RBAC/CSRF y auditoría).
- **Decisión:** [ADR-0015](adr/ADR-0015-alta-administrativa-de-funcionarios.md).

## 11. Entrega operativa: login sin dispositivo y registro público directo (2026-12-21)

- **Problema corregido:** el login devolvía `403 Dispositivo no autorizado` al cambiar de navegador/equipo. Se eliminó la comparación de `bound_device_id` en `backend/routes/auth.routes.ts`; el dispositivo queda como dato informativo y el login solo valida contraseña, estado y sesión.
- **Códigos de formalización:** reservados a cuentas `PRECARGADO` (precargas existentes y altas de `SUPER_ADMIN`). Se conservan los códigos ya existentes.
- **Solicitudes públicas:** `RegistrationRequestModal.tsx` solicita contraseña y confirmación (mínimo 10); migración aditiva `008_registration_request_passwords` agrega `password_hash`/`password_salt` a `solicitudes_registro`; al aprobar se crea una cuenta `ENROLADO` con esa contraseña y sin invitación.
- **Pruebas:** `tests/security/login-without-device-binding.test.ts` y `tests/security/registration-requests.test.ts`. Verificación adicional en `tests/security/admin-user-creation.test.ts`: un `SUPER_ADMIN` crea otro `SUPER_ADMIN`, este formaliza, inicia sesión y crea nuevos usuarios `SUPER_ADMIN`.
- **Skills cargadas:** `archify` y `best-practices` para planificación y revisión de seguridad antes de implementar.
- **Decisión:** [ADR-0016](adr/ADR-0016-login-sin-dispositivo-y-registro-publico-directo.md).

## 12. Edición persistente de roles y validación de fotografía (2026-12-21)

- **Problema corregido:** “Editar Usuario y Permisos” solo modificaba `users` en estado local de React; los cambios de rol/permisos no persistían. Además una `fotoPerfilUrl` truncada producía `ERR_INVALID_URL` en el directorio.
- **Implementación:** `PUT /api/v1/admin/users/:userId` (SUPER_ADMIN + CSRF), `SqliteStore.adminUpdateUser` con validación y auditoría; revocación de sesiones del usuario editado si cambian atributos de seguridad; bloqueo de autoprivilegio y del último `SUPER_ADMIN` activo; modal conectado a la API; `isValidProfileImageUrl()` en `src/utils/profileImage.ts` con avatar de iniciales como respaldo.
- **Pruebas:** `tests/security/admin-user-creation.test.ts` (persistencia de rol/permisos, revocación de sesiones, auditoría y autoprotección) y `tests/unit/profile-image.test.ts`.
- **Decisión:** [ADR-0017](adr/ADR-0017-edicion-persistente-de-usuarios.md).
