# Manual de Seguridad — SGDO-VSCC

**Referencia canónica:** [SEGURIDAD_ACCESOS.md](../SEGURIDAD_ACCESOS.md) · [05_GUIA_SEGURIDAD_Y_PERMISOS.md](../05_GUIA_SEGURIDAD_Y_PERMISOS.md)

## 1. Controles implementados

- Contraseñas `scrypt` con sal aleatoria; sin credenciales por defecto.
- Sesiones persistidas revocables (`sessions`), token HMAC-SHA256 con `jti`, cookie `HttpOnly` `sgdo_session` (`SameSite=Strict`; `Secure` en producción solo con HTTPS, controlado por `COOKIE_SECURE`; el despliegue HTTP de `sgdo.mippci.gob.ve` usa `COOKIE_SECURE=false` según [ADR-0014](../adr/ADR-0014-operacion-http-sin-tls.md)).
- CSRF de doble envío (`sgdo_csrf` + `X-CSRF-Token`) en mutaciones por cookie.
- RBAC en servidor (`requireRoles`, `requireExactRole`, `requireModulePermission`) y roles RACI por ente.
- Separación de funciones en capturas: capturador ≠ revisor.
- Formalización con invitación HMAC de un solo uso para cuentas `PRECARGADO`; el `bound_device_id` es informativo y no bloquea el login. Las solicitudes públicas aprobadas inician sesión directamente con su contraseña.
- Bloqueo por intentos fallidos; límites de tasa; CORS restringido.
- Auditoría append-only con cadena de hashes; sellos inmutables encadenados con Merkle RFC 6962.
- Cabeceras de seguridad (`nosniff`, `DENY`, `Referrer-Policy`, `Permissions-Policy`, CORP; COOP/HSTS solo sobre HTTPS; CSP en producción).

## 2. Controles ausentes o parciales

- MFA/Passkeys/biometría/NFC no implementados (el campo `dobleFactorAuth` es de UI).
- Firma PKI/certificado ministerial no implementada; no afirmar no repudio criptográfico PKI.
- Recuperación automática deshabilitada (`503`) hasta canal OTP seguro.
- La inmutabilidad por triggers no protege frente a un administrador con acceso directo al archivo SQLite.
- CSP permite recursos externos (fuentes/teselas) → deuda air-gapped.

## 3. Manejo de secretos

- No versionar `.env`, `backend/data/*.db*`, `server_key.secret`, `invitaciones_formalizacion.csv`, `usuarios.md`.
- `SESSION_SECRET` ≥ 32 caracteres gestionado fuera del repositorio; rotación invalida sesiones activas.
- Códigos de invitación entregados por canal seguro y de un solo uso.

## 4. Respuesta a incidentes

1. Contener: revocar sesiones/usuario afectado y cambiar contraseña.
2. Preservar evidencia: copiar base y logs sin modificar.
3. Analizar: revisar `audit_events`, `sessions` y accesos administrativos.
4. Restaurar y documentar en bitácora; aplicar acciones correctivas y ADR si cambia el diseño.

## 5. Referencias

- [SEGURIDAD_ACCESOS.md](../SEGURIDAD_ACCESOS.md) · [AUDITORIA_TECNICA_SGDO_VSCC.md](../AUDITORIA_TECNICA_SGDO_VSCC.md) · [ACEPTACION_ENTREGA.md](../ACEPTACION_ENTREGA.md)
