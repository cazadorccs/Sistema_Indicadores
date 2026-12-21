# ADR-0005: Formalización de Cuentas Precargadas por Invitación

**Fecha:** 2026-12-09
**Estado:** Aprobado (parcialmente modificado por [ADR-0016](ADR-0016-login-sin-dispositivo-y-registro-publico-directo.md))
**Contexto Institucional:** Vicepresidencia Sectorial de Comunicación y Cultura (VSCC) — MIPPCI
**Autores:** Equipo de Arquitectura e Ingeniería de Software

> **Nota de vigencia (2026-12-21):** el flujo de invitación para cuentas `PRECARGADO` sigue vigente. Por [ADR-0016](ADR-0016-login-sin-dispositivo-y-registro-publico-directo.md), el `bound_device_id` es informativo y ya no bloquea el login ni es obligatorio para formalizar.

---

## 1. Contexto y Problema

El alta de funcionarios de los entes adscritos requiere precargar sus cuentas con
nombre, correo y ente, pero sin cédula, teléfono, fotografía ni contraseña. Se
necesita que cada persona complete esos datos por sí misma mediante un flujo
guiado: **seleccionar ente → seleccionar nombre → completar datos faltantes →
formalizar**.

Permitir que cualquiera seleccione un nombre y asigne una contraseña equivaldría a
autenticar por identificador público. Eso permitiría apropiarse de una cuenta
conociendo la lista de funcionarios.

## 2. Decisión

Se precargan las cuentas en estado `PRECARGADO` y se entrega a cada funcionario
un **código de invitación de un solo uso** por un canal institucional confiable.

El flujo es:

1. `GET /api/v1/auth/preload/entes` devuelve los entes y nombres con invitación
   vigente. Solo expone `id`, nombre, apellido y cargo; nunca correo, cédula ni
   teléfono.
2. El funcionario elige su ente y su nombre.
3. `POST /api/v1/auth/preload/verify` valida el código por HMAC-SHA256, exige que
   la cuenta siga `PRECARGADO`, que la invitación no esté usada ni vencida, y
   emite una sesión temporal `formalization` de 15 minutos en cookie `HttpOnly`.
4. El formulario de formalización recoge cédula, teléfono, cargo y dependencia
   faltantes, además de fotografía, contraseña y vinculación de dispositivo.
5. `POST /api/v1/auth/formalize` valida la cédula, impide duplicados, actualiza la
   ficha, marca la invitación como usada y emite la sesión definitiva.

El código se guarda como HMAC con `SERVER_SECRET`; el valor en claro solo se
escribe una vez en `backend/data/invitaciones_formalizacion.csv`, archivo ignorado
por Git y destinado a entrega segura.

## 3. Alternativas Evaluadas

- **Selección por nombre sin verificación.** Descartado: permite apropiarse de
  cualquier cuenta conociendo la lista.
- **OTP por correo.** Descartado por ahora: no existe un canal institucional
  verificado y la recuperación automática está deshabilitada.
- **Aprobación manual del administrador para cada solicitud.** Viable, pero más
  lenta y con más carga operativa. Se puede añadir después como respaldo.
- **Contraseña temporal asignada por el administrador.** Mantiene el flujo
  anterior, pero obliga a distribuir una credencial por cada funcionario y no
  resuelve la captura de datos faltantes.

## 4. Contratos y Compatibilidad

- No se modifica el login existente ni el flujo de formalización de usuarios con
  contraseña provisional.
- Se agregan columnas `formalization_invite_hash`, `formalization_invite_exp` y
  `formalization_invite_used_at` con migración `004_preloaded_formalization_invites`.
- El endpoint de formalización acepta opcionalmente `cedula`, `telefono`, `cargo`
  y `dependencia`; para cuentas con cédula `PENDIENTE-*` la cédula es obligatoria.
- La cédula se normaliza a `V-12345678` o `E-12345678` y se valida contra
  duplicados antes de actualizar.
- Los endpoints públicos usan límite de intentos: 30/min para el listado y
  10/min para la verificación.

## 5. Consecuencias

- **Positivas:** altas guiadas sin credenciales por defecto; datos faltantes
  capturados por el propio funcionario; invitaciones revocables por vencimiento;
  auditoría de verificación, rechazo y formalización; el listado no expone datos
  de contacto.
- **Negativas:** el administrador debe distribuir códigos por un canal seguro; la
  lista de nombres pendientes es visible para quien consulte el endpoint público;
  si se pierde el CSV, deben regenerarse invitaciones.
- **Seguridad:** el código es de alta entropía, de un solo uso y con vencimiento.
  No sustituye la verificación de identidad institucional ni una PKI.

## 6. Verificación

- `tests/security/preloaded-formalization.test.ts`: código correcto, incorrecto,
  vencido, usado, cédula duplicada, cédula provisional obligatoria y proyección
  pública sin correo/cédula.
- `npx tsc --noEmit`
- `npm test`
- `npm run quality-gate`
- `npm run build`
- `npm audit --omit=dev --audit-level=high`

## 7. Reversión

La migración es aditiva. Para revertir el flujo basta con deshabilitar los
endpoints y el botón del login; las columnas de invitación pueden quedar sin uso.
No se eliminan cuentas ni datos existentes.
