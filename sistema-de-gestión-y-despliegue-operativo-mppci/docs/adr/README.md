# Registro de Decisiones de Arquitectura (ADR) — SGDO-VSCC

Cada decisión arquitectónica relevante se registra en un archivo numerado secuencialmente. Las decisiones aceptadas no se editan para cambiar su sentido: si cambian, se crea un nuevo ADR que reemplace al anterior.

## Estados permitidos

- `Propuesto`: en discusión, no implementado.
- `Aceptado`: decisión vigente e implementada.
- `Rechazado`: alternativa evaluada y descartada.
- `Reemplazado`: sustituido por un ADR posterior (indicar cuál).
- `Deprecado`: ya no aplica.

## Índice de ADRs existentes

| ADR | Título | Estado |
|---|---|---|
| [ADR-0001](ADR-0001-adopcion-sqlite-y-node-test.md) | Adopción de SQLite y Node Test | Aceptado |
| [ADR-0002](ADR-0002-retiro-analisis-asistido-ia.md) | Retiro del análisis asistido por IA | Aceptado |
| [ADR-0003](ADR-0003-flujo-por-etapas-y-tableros-especializados.md) | Flujo por etapas y tableros especializados | Aceptado |
| [ADR-0004](ADR-0004-jerarquia-vistas-tablero-ministerial.md) | Jerarquía de vistas del tablero ministerial | Aceptado |
| [ADR-0005](ADR-0005-formalizacion-cuentas-precargadas.md) | Formalización de cuentas precargadas | Aceptado (dispositivo no bloqueante por ADR-0016) |
| [ADR-0006](ADR-0006-registro-publico-con-aprobacion.md) | Registro público con aprobación | Aceptado (aprobación directa sin invitación por ADR-0016) |
| [ADR-0007](ADR-0007-plantilla-excel-filtrada-por-ente.md) | Plantilla Excel filtrada por ente | Aceptado |
| [ADR-0008](ADR-0008-pestanas-eje1-por-checklist.md) | Pestañas Eje 1 por checklist | Aceptado |
| [ADR-0009](ADR-0009-validacion-real-celdas-excel.md) | Validación real de celdas Excel | Aceptado |
| [ADR-0010](ADR-0010-filtrado-filas-eje1-por-checklist.md) | Filtrado de filas Eje 1 por checklist | Aceptado |
| [ADR-0011](ADR-0011-completado-catalogo-eje1.md) | Completado del catálogo SCIC Eje 1 | Aceptado |
| [ADR-0012](ADR-0012-estructura-raci-multi-usuario-por-ente.md) | Estructura RACI multi-usuario por ente | Aceptado |
| [ADR-0013](ADR-0013-periodicidad-diaria-semanal-y-consolidado-mensual.md) | Periodicidad diaria/semanal y consolidado mensual | Aceptado |
| [ADR-0014](ADR-0014-operacion-http-sin-tls.md) | Operación por HTTP sin TLS para `sgdo.mippci.gob.ve` | Aceptado |
| [ADR-0015](ADR-0015-alta-administrativa-de-funcionarios.md) | Alta administrativa directa de funcionarios con invitación y contraseña provisional | Aceptado |
| [ADR-0016](ADR-0016-login-sin-dispositivo-y-registro-publico-directo.md) | Login sin bloqueo por dispositivo y registro público directo sin invitación | Aceptado |
| [ADR-0017](ADR-0017-edicion-persistente-de-usuarios.md) | Edición administrativa persistente de usuarios y validación de fotografía | Aceptado |

## Cómo crear un nuevo ADR

1. Copiar [template.md](template.md).
2. Nombrar `ADR-00NN-titulo-corto-en-kebab-case.md` con el siguiente número secuencial.
3. Completar todas las secciones con evidencia de código/documentos.
4. Actualizar este índice y enlazarlo desde el documento afectado.
