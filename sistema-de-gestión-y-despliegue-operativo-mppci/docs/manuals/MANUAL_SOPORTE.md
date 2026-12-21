# Manual de Soporte — SGDO-VSCC

**Referencias:** [06_MANUAL_OPERACIONES_Y_CHECKLIST.md](../06_MANUAL_OPERACIONES_Y_CHECKLIST.md) · [08_MANUAL_DEL_SISTEMA.md](../08_MANUAL_DEL_SISTEMA.md) · [10_MANUAL_DE_USUARIO.md](../10_MANUAL_DE_USUARIO.md)

## 1. Diagnóstico inicial

1. Verificar salud: `GET /api/v1/health`.
2. Revisar logs del proceso (`npm run dev` / `npm run start`) **sin exponer secretos** en tickets.
3. Confirmar hora/zona institucional (`America/Caracas`) para ventanas de captura.
4. Identificar usuario, ente, rol RACI y captura afectada con identificadores no sensibles.

## 2. Incidentes frecuentes

| Síntoma | Causa probable | Acción de soporte |
|---|---|---|
| `401` en todas las APIs | Sesión expirada/revocada o cookie ausente | Re-login; revisar `sessions` y revocaciones |
| `403` captura semanal | Hoy no es viernes (VET) o falta `OPERADOR_ENTE` | Validar calendario y asignación RACI |
| `403` revisión | Falta `COORDINADOR_INDICADORES_ENTE` o es el autor | Asignar coordinador distinto |
| `409` al guardar | Captura `EN_REVISION` o `APROBADO`, o corte cerrado | Consultar estado e historial |
| `503` recuperación | Función deshabilitada por diseño | Procedimiento administrativo |
| Error de SQLite al arrancar | Archivo bloqueado/corrupto/permisos | Preservar archivo, restaurar respaldo verificado |
| `bound_device_id` distinto | Ya no bloquea: el dispositivo es informativo | Ingresar con contraseña desde cualquier equipo |
| Enlace o diagrama no carga en documentación | Archivo faltante o ruta relativa | Verificar `docs/INDICE_DOCUMENTACION.md` y ejecutar validación documental |

## 3. Cadena de auditoría

- Consultar `GET /api/v1/audit/verify` con usuario autorizado.
- Si la verificación falla, preservar la base y escalar a seguridad; no editar tablas manualmente.

## 4. Escalamiento

- Incidente de seguridad: aislar sesiones/usuarios, preservar evidencia y notificar al responsable de seguridad.
- Pérdida de datos: detener escrituras, restaurar último respaldo verificado y documentar en bitácora.
