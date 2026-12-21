# Manual del Administrador — SGDO-VSCC

**Referencias:** [09_MANUAL_DE_ADMINISTRACION.md](../09_MANUAL_DE_ADMINISTRACION.md) · [05_GUIA_SEGURIDAD_Y_PERMISOS.md](../05_GUIA_SEGURIDAD_Y_PERMISOS.md)

## 1. Acceso administrativo

El rol `SUPER_ADMIN` gestiona usuarios, asignaciones RACI por ente, solicitudes de registro y sesiones. No firma como `MINISTRO` ni hereda acceso C-Level.

## 2. Tareas frecuentes

| Tarea | Procedimiento |
|---|---|
| Registrar nuevo funcionario | Gestión de Usuarios → Nuevo Usuario → completar datos, ente, rol y permisos → opcionalmente contraseña provisional (mínimo 10) → Registrar Funcionario → entregar por canal seguro el código de invitación y/o la clave provisional |
| Aprobar registro público | Gestión de Usuarios → Solicitudes de Registro → Aprobar y avisar que ya puede iniciar sesión con la contraseña que definió en la solicitud |
| Asignar operador/coordinador RACI | Gestión de Usuarios → Asignaciones RACI por Ente → seleccionar funcionario, ente y rol → Asignar rol RACI |
| Revocar rol RACI | Asignaciones RACI por Ente → Revocar |
| Cambiar contraseña | Directorio → acción de cambio administrativo (revoca sesiones del usuario) |
| Forzar re-enrolamiento | Directorio → Restablecer a `PRECARGADO` (revoca sesiones y dispositivo) |
| Revocar sesión | Botón Sesiones Activas → revocar sesión o todas las del usuario |
| Verificar auditoría | Módulo Auditoría → consulta de eventos y verificación de cadena |

## 3. Mínimo operativo por ente

- Al menos un `OPERADOR_ENTE`.
- Al menos un `COORDINADOR_INDICADORES_ENTE` distinto del operador.
- Opcional: `AUTORIDAD_ENTE` (consulta) y `AUDITOR_ENTE` (fiscalización).

## 4. Seguridad operativa

- No compartir el código de invitación de cuentas `PRECARGADO` ni almacenarlo en texto plano fuera del CSV local ignorado por Git.
- No reutilizar contraseñas; el mínimo es 10 caracteres (bootstrap de administrador ≥ 12).
- Mantener respaldos cifrados antes de cambios administrativos masivos.
- La recuperación automática está deshabilitada; usar procedimiento administrativo.
