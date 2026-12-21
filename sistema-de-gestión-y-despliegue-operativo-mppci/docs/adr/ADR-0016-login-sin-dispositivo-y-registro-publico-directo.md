# ADR-0016: Login sin bloqueo por dispositivo y registro público directo sin invitación

**Fecha:** 2026-12-21  
**Estado:** Aceptado  
**Contexto institucional:** VSCC / MPPCI — SGDO-VSCC  
**Autores:** Equipo de Arquitectura e Ingeniería de Software  
**Relacionado:** [ADR-0005](ADR-0005-formalizacion-cuentas-precargadas.md), [ADR-0006](ADR-0006-registro-publico-con-aprobacion.md), [ADR-0015](ADR-0015-alta-administrativa-de-funcionarios.md)

---

## 1. Contexto y problema

Para la entrega operativa del sistema se reportó que un funcionario con contraseña nueva no podía ingresar: el backend respondía `403 Dispositivo no autorizado` porque `localStorage.sgdo_bound_device_id` no coincidía con el dispositivo guardado al formalizar. Además, el flujo público de registro aprobaba solicitudes creando cuentas `PRECARGADO` con códigos de formalización adicionales, lo que complicaba la entrega cuando el funcionario ya había definido su contraseña. Se requiere:

- Mantener códigos de formalización **solo** para cuentas ya precargadas y para las creadas por `SUPER_ADMIN`.
- Permitir que las solicitudes públicas aprobadas generen cuentas utilizables sin código.
- Simplificar el login eliminando el bloqueo por dispositivo, conservando autenticación por contraseña, RBAC, sesiones y auditoría.

## 2. Decisión

1. **Login sin bloqueo por dispositivo:** se elimina en `backend/routes/auth.routes.ts` la comparación `bound_device_id` que devolvía `403`. Un usuario `ENROLADO` puede iniciar sesión con su contraseña desde cualquier navegador o equipo. El campo `bound_device_id` permanece como dato informativo del enrolamiento.
2. **Formalización solo para `PRECARGADO`:** conservan el código de invitación las cuentas ya precargadas y las creadas mediante `POST /api/v1/admin/users` (alta de `SUPER_ADMIN`). El `boundDeviceId` deja de ser obligatorio en `POST /api/v1/auth/formalize` y en `SqliteStore.formalizeUsuario`.
3. **Registro público directo:** el formulario `Solicitud de Registro Institucional` solicita contraseña y confirmación (mínimo 10 caracteres). `POST /api/v1/auth/register-request` valida y almacena `password_hash`/`password_salt` con scrypt en `solicitudes_registro` mediante la migración aditiva `008_registration_request_passwords`.
4. Al aprobar una solicitud (`POST /api/v1/admin/registration-requests/approve`), se crea una cuenta `ACTIVO` + `ENROLADO`, con la contraseña de la solicitud, derivada al ente y **sin** código de invitación ni registro en `invitaciones_formalizacion.csv`. El administrador no ve hashes ni sales: `getRegistrationRequests()` los excluye.
5. Las solicitudes pendientes antiguas sin contraseña no pueden aprobarse; el administrador debe rechazarlas y pedir un nuevo registro.
6. Se conservan los códigos existentes en `backend/data/invitaciones_formalizacion.csv` y los hashes HMAC ya guardados para cuentas `PRECARGADO`; no se regeneran.

## 3. Alternativas consideradas

| Alternativa | Pros | Contras | Motivo de descarte |
|---|---|---|---|
| Solo eliminar el bloqueo por dispositivo y mantener códigos para solicitudes públicas | Cambio mínimo | Mantiene códigos y pasos extra para cuentas que ya definieron contraseña | No cumple “solo códigos para precargadas y altas de SUPER_ADMIN” |
| Crear cuentas públicas activas sin contraseña y asignarla después | No toca el formulario | Riesgo de cuentas sin credencial y trabajo manual extra | Inseguro e incómodo para la entrega |
| Registro público con contraseña y aprobación directa (elegida) | Flujo simple: solicitar → aprobar → iniciar sesión; códigos reservados a precargadas/admin | La contraseña viaja por HTTP en el despliegue actual sin TLS | Aceptado explícitamente para la entrega; ver riesgos |

## 4. Consecuencias

- **Positivas:** desaparece el error `Dispositivo no autorizado`; los funcionarios con cuenta aprobada inician sesión directamente con su contraseña; las cuentas precargadas existentes conservan sus códigos de formalización.
- **Negativas / impacto:** el dispositivo ya no impide el uso de una contraseña filtrada desde otro equipo. Las cuentas públicas aprobadas no tienen foto ni formalización asociada. El despliegue HTTP sin TLS (ADR-0014) implica que credenciales y códigos viajan sin cifrado; se mantiene la recomendación de red segmentada/VPN y migrar a TLS.
- **Riesgos y mitigaciones:** se conservan bloqueo por 5 intentos fallidos, RBAC, sesiones revocables, CSRF, validación de contraseña mínima 10, scrypt y auditoría. La aprobación administrativa sigue siendo obligatoria antes de habilitar la cuenta pública.

## 5. Contratos y compatibilidad

- Migración aditiva `008_registration_request_passwords`: columnas `password_hash` y `password_salt` en `solicitudes_registro`.
- `POST /api/v1/auth/register-request` exige `password` (mínimo 10, no credenciales históricas por defecto).
- `POST /api/v1/admin/registration-requests/approve` responde `{ success, message, user }`; ya no devuelve `inviteCode`/`inviteExpiresAt`.
- `POST /api/v1/auth/formalize`: `boundDeviceId` pasa a ser opcional.
- `POST /api/v1/auth/login`: `boundDeviceId` se acepta por compatibilidad pero no produce rechazo por dispositivo.
- Se mantienen `GET/POST /api/v1/admin/users` (alta directa `PRECARGADO` + invitación) y `/api/v1/auth/preload/*` para cuentas precargadas.

## 6. Verificación

- `tests/security/login-without-device-binding.test.ts`: login `ENROLADO` desde otro dispositivo y sin identificador; contraseña incorrecta sigue en `401`.
- `tests/security/registration-requests.test.ts`: contraseña cifrada en solicitud, no exposición en listado, rechazo de contraseñas débiles/ausentes, aprobación crea `ENROLADO` sin invitación, login posterior sin código y bloqueo de solicitudes antiguas sin contraseña.
- `tests/security/admin-user-creation.test.ts`, `preloaded-formalization.test.ts`: altas de `SUPER_ADMIN` y formalización con códigos siguen funcionando.
- `npx tsc --noEmit`, `npm test` (164 pruebas / 31 suites), `npm run quality-gate`, `npm run build`, `npm audit --omit=dev --audit-level=high`.

## 7. Rollback

Revertir el cambio en `auth.routes.ts` restaura el bloqueo por dispositivo. La migración `008` es aditiva y las columnas pueden quedar sin uso; para volver temporalmente al flujo de invitación en solicitudes públicas sería necesario restablecer el código de `approveRegistrationRequest` y el formulario sin contraseña. Las cuentas `ENROLADO` creadas por aprobación siguen siendo cuentas válidas.
