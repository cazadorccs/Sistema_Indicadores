# ADR-0006: Registro Público de Cuentas No Precargadas con Aprobación Administrativa

**Fecha:** 2026-12-09
**Estado:** Aprobado (aprobación directa sin invitación desde [ADR-0016](ADR-0016-login-sin-dispositivo-y-registro-publico-directo.md))
**Contexto Institucional:** Vicepresidencia Sectorial de Comunicación y Cultura (VSCC) — MIPPCI
**Autores:** Equipo de Arquitectura e Ingeniería de Software

> **Nota de vigencia (2026-12-21):** la solicitud pública sigue requiriendo aprobación administrativa, pero ahora incluye contraseña. Al aprobar se crea una cuenta `ENROLADO` habilitada para iniciar sesión directamente, sin código de invitación. Los códigos de formalización quedan reservados a cuentas `PRECARGADO` (precargas existentes y altas de `SUPER_ADMIN`). Ver [ADR-0016](ADR-0016-login-sin-dispositivo-y-registro-publico-directo.md).

---

## 1. Contexto y Problema

La precarga manual cubre a los funcionarios identificados por el Despacho, pero no
a todos los integrantes de los entes adscritos. Se necesita que una persona no
precargada pueda **seleccionar su ente y solicitar su registro**, completando sus
datos, sin que ello cree acceso inmediato ni permita suplantar a otro funcionario.

El registro abierto con creación inmediata de cuenta y contraseña sería un riesgo
de seguridad: cualquiera podría registrarse en cualquier ente y operar como
funcionario.

## 2. Decisión

Se implementa un flujo de **solicitud pública con aprobación administrativa**:

1. `GET /api/v1/auth/register/entes` devuelve el catálogo de entes habilitados
   (se excluyen despachos centrales y viceministerios).
2. `POST /api/v1/auth/register-request` recibe ente, nombre, apellido, cédula,
   correo, teléfono y cargo. Valida formato de cédula, correo y teléfono, y
   rechaza duplicados contra cuentas y solicitudes pendientes.
3. La solicitud queda en `solicitudes_registro` con estado `PENDIENTE`. **No crea
   cuenta ni concede acceso.**
4. El administrador revisa la bandeja **Solicitudes de Registro** en el panel de
   usuarios y aprueba o rechaza.
5. Al aprobar, el sistema:
   - crea la cuenta en estado `ACTIVO` y `PRECARGADO`;
   - deriva los permisos iniciales del eje principal del ente;
   - genera una invitación de un solo uso (HMAC-SHA256, 30 días);
   - devuelve el código en claro **una sola vez** al administrador y lo anexa al
     archivo local de invitaciones.
6. El funcionario completa la formalización existente con fotografía, contraseña
   y vinculación de dispositivo usando el código de invitación.

## 3. Alternativas Evaluadas

- **Registro abierto con cuenta activa inmediata.** Descartado: suplantación y
  creación de cuentas no verificadas.
- **OTP por correo.** Descartado por ahora: no existe canal institucional
  verificado y la recuperación automática está deshabilitada.
- **Solo precarga manual.** Descartado: no escala para todos los entes.
- **Aprobación administrativa con invitación.** Elegido: mantiene el control
  institucional y reutiliza el flujo de formalización ya auditado.

## 4. Contratos y Compatibilidad

- Migración aditiva `005_registration_requests` con la tabla
  `solicitudes_registro` y sus índices.
- No se modifican las tablas de usuarios, sesiones, auditoría ni sellos.
- Los endpoints administrativos exigen `SUPER_ADMIN` y CSRF para mutaciones.
- Los endpoints públicos tienen límite de intentos: 30/min para el catálogo y
  5/min para el envío de solicitudes.
- El registro no permite elegir rol, permisos ni nivel de acceso: el servidor los
  deriva del ente y del flujo.
- Se agregaron los radios regionales de YVKE a los entes con captura de Eje 1.

## 5. Consecuencias

- **Positivas:** cobertura de funcionarios no identificados previamente; control
  administrativo previo al acceso; reutilización de invitaciones y formalización;
  auditoría de creación, aprobación y rechazo.
- **Negativas:** el administrador debe revisar y entregar códigos; la bandeja
  puede acumular solicitudes; el formulario público requiere validación manual
  de identidad institucional.
- **Seguridad:** una solicitud aprobada no equivale a identidad verificada. La
  aprobación debe basarse en canales institucionales y en la nómina del ente.

## 6. Verificación

- `tests/security/registration-requests.test.ts`: registro válido, ente inválido,
  cédula inválida, duplicados, aprobación con invitación verificable, doble
  aprobación, rechazo y filtro por estado.
- `npx tsc --noEmit`
- `npm test`
- `npm run quality-gate`
- `npm run build`
- `npm audit --omit=dev --audit-level=high`

## 7. Reversión

La migración es aditiva. Para deshabilitar el flujo basta con retirar los
endpoints y los botones de la interfaz; las solicitudes y cuentas creadas pueden
conservarse para auditoría. No se eliminan datos existentes.
