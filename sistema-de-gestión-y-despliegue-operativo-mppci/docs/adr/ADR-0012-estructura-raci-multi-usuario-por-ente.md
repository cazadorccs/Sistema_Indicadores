# ADR-0012: Estructura RACI Multi-Usuario por Ente y Flujo de Aprobación de Capturas

**Fecha:** 2026-12-18
**Estado:** Aprobado
**Contexto Institucional:** Vicepresidencia Sectorial de Comunicación y Cultura (VSCC) — MIPPCI
**Autores:** Equipo de Arquitectura e Ingeniería de Software
**Relacionado:** ADR-0001 (SQLite), ADR-0003 (flujo por etapas), `docs/SEGURIDAD_ACCESOS.md`

---

## 1. Contexto y Problema

Cada ente adscrito operaba con un único responsable de captura y un único
`rol_sistema` por usuario. Eso impedía que en un mismo ente coexistieran:

- quien **captura** los indicadores (R),
- quien **valida y aprueba** la carga (C/A),
- quien **consulta y decide** como máxima autoridad del ente (I),
- quien **fiscaliza** la trazabilidad (C/I).

Además, el guardado de capturas (`POST /api/v1/captura/guardar`) dejaba el
registro en un estado implícitamente definitivo: no existía un paso de revisión
institucional ni una separación de funciones que impidiera que el autor de la
captura la aprobara por sí mismo.

Se detectó también un defecto de montaje en `backend/app.ts`: los middleware
`requireRoles(...)` de auditoría y cortes se aplicaban a nivel de prefijo
`/api/v1`, por lo que bloqueaban con `403` a los operadores que intentaban usar
`/api/v1/captura/*`. La autorización se movió a cada ruta de su router.

## 2. Decisión

### 2.1 Roles RACI asignables por ente

Se definen cuatro roles de asignación por ente, independientes del `rol_sistema`:

| Rol de ente | RACI | Función |
|---|---|---|
| `OPERADOR_ENTE` | **R** | Registra, corrige y envía los indicadores del ente. |
| `COORDINADOR_INDICADORES_ENTE` | **C/A** | Revisa, observa y aprueba la carga definitiva. |
| `AUTORIDAD_ENTE` | **I** | Consulta resultados consolidados y estado; no edita. |
| `AUDITOR_ENTE` | **C/I** | Fiscaliza trazabilidad e historial de la captura. |

Un usuario puede tener múltiples asignaciones en uno o varios entes
(`usuario_asignaciones_ente`), y un ente alberga varios usuarios con roles
distintos. Las asignaciones solo las administra `SUPER_ADMIN`
(`/api/v1/admin/ente-assignments*`, con CSRF en mutaciones).

### 2.2 Flujo de estados de la captura semanal

```text
BORRADOR ──(operador envía)──► EN_REVISION ──(coordinador aprueba)──► APROBADO
    ▲                                │
    │                                └─(coordinador observa)──► OBSERVADO
    │                                                                │
    └──────────(operador edita)──► CORREGIDO ◄──(operador edita)────┘
                                      │
                                      └──(operador reenvía)──► EN_REVISION
```

- `BORRADOR`, `OBSERVADO` y `CORREGIDO`: editables por `OPERADOR_ENTE`.
- `EN_REVISION`: bloqueada para edición; solo el coordinador decide.
- `APROBADO`: **carga definitiva** e inmutable.

### 2.3 Separación de funciones y trazabilidad

- El operador que creó o envió la captura no puede revisarla ni aprobarla
  aunque también tenga el rol `COORDINADOR_INDICADORES_ENTE` en el ente.
- La aprobación exige que la captura esté `EN_REVISION`.
- Observar exige comentario obligatorio.
- Cada transición se registra en `captura_historial_estados` (append-only, con
  triggers que impiden `UPDATE`/`DELETE`) y en `audit_events`.
- Triggers en SQLite impiden modificar o eliminar una captura `APROBADO` y
  bloquear cualquier cambio en `payload_json`, `audit_hash` o
  `valores_indicador` cuando la captura está `EN_REVISION`.
- El cierre de corte (`POST /api/v1/cortes/cerrar`) exige que todas las
  capturas del corte estén `APROBADO`.

### 2.4 Compatibilidad con roles históricos

La migración `006_raci_ente_capture_workflow` traduce automáticamente:

- `SALA_OPERATIVA_ENTE` → `OPERADOR_ENTE` en su ente.
- `DIRECTOR_GENERAL` → `COORDINADOR_INDICADORES_ENTE` en su ente.
- `ANALISTA_ESTADISTICA` → `AUDITOR_ENTE` en su ente.

`INSERT OR IGNORE` respeta revocaciones explícitas (`activo = 0`). Si un usuario
tiene asignaciones registradas, la base es la única fuente de verdad y una
revocación no se resucita por el rol histórico de sistema.

## 3. Esquema y Contratos

### 3.1 Migración `006_raci_ente_capture_workflow`

- Nueva tabla `usuario_asignaciones_ente(id, usuario_id, ente_id, rol_ente,
  activo, asignado_por, created_at, updated_at)` con `UNIQUE(usuario_id,
  ente_id, rol_ente)` y FK a `usuarios_institucionales(id)`.
- Nueva tabla `captura_historial_estados(id, captura_id, estado_anterior,
  estado_nuevo, actor_id, actor_role, comentario, created_at)`.
- Columnas nuevas en `registros_captura`: `estado` (default `BORRADOR`),
  `enviado_por`, `enviado_at`, `revisado_por`, `revisado_at`, `observaciones`,
  `aprobado_por`, `aprobado_at`, `version`.
- Triggers: `prevent_captura_update_aprobada`,
  `prevent_captura_delete_aprobada`,
  `prevent_captura_payload_en_revision`,
  `prevent_valores_insert_locked`, `prevent_valores_update_locked`,
  `prevent_valores_delete_locked`, `prevent_captura_hist_update`,
  `prevent_captura_hist_delete`.
- Las capturas heredadas se registran en el historial con estado `BORRADOR`.

### 3.2 Endpoints

| Método y ruta | Autorización | Resultado |
|---|---|---|
| `POST /api/v1/captura/guardar` | `OPERADOR_ENTE` del ente (o apoyo global `SUPER_ADMIN`/`VICEMINISTRO`) | Crea/actualiza borrador; rechaza `409` en `EN_REVISION`/`APROBADO` |
| `POST /api/v1/captura/enviar` | `OPERADOR_ENTE` del ente | `BORRADOR`/`OBSERVADO`/`CORREGIDO` → `EN_REVISION` |
| `POST /api/v1/captura/revisar` | `COORDINADOR_INDICADORES_ENTE` del ente y no autor | `APROBAR` u `OBSERVAR` (comentario obligatorio) |
| `GET /api/v1/captura/estado` | Rol RACI del ente o lector global | Captura, historial y permisos efectivos |
| `GET /api/v1/captura/bandeja` | Filtra por entes con rol del usuario; lectores globales ven todos | Capturas por estado |
| `GET /api/v1/admin/ente-assignments` | `SUPER_ADMIN` | Asignaciones vigentes y catálogo de roles |
| `POST /api/v1/admin/ente-assignments/assign` | `SUPER_ADMIN` + CSRF | Crea/reactiva asignación |
| `POST /api/v1/admin/ente-assignments/revoke` | `SUPER_ADMIN` + CSRF | Revoca asignación (`activo = 0`) |

`toPublicUser` incluye `asignacionesEnte` para que el cliente muestre las
acciones permitidas; el servidor siempre revalida contra SQLite.

### 3.3 Frontend

- `src/utils/capturePermissions.ts`: helpers `getUserEnteRoles`,
  `canUserCaptureForEnte`, `canUserReviewEnte`, `canUserReadEnteWorkflow` y
  catálogo `ENTE_ROLE_OPTIONS`. Si `asignacionesEnte` está presente, manda el
  backend; si no, se mantiene el mapeo histórico.
- `src/components/CapturaWorkflowPanel.tsx`: panel de estado, historial
  inmutable, acciones de envío/revisión y bandeja de capturas `EN_REVISION`.
- `src/components/DataCaptureModule.tsx`: guarda el borrador y envía a revisión
  contra el backend; refresca el panel tras cada operación.
- `src/components/UserManagementPanel.tsx`: nueva pestaña **Asignaciones RACI
  por Ente** para asignar y revocar roles por ente.

## 4. Alternativas Evaluadas

- **Un solo rol RACI por ente:** descartado; impide que un ente tenga operador,
  coordinador, autoridad y auditor coexistiendo.
- **Permitir que el mismo operador apruebe su captura:** descartado por
  separación de funciones; se bloquea en servidor.
- **Aprobación por indicador individual:** postergado para una fase posterior;
  el paquete semanal por ente cubre el flujo operativo actual.
- **Reapertura de capturas aprobadas:** descartado en esta fase para preservar
  la inmutabilidad de la carga definitiva.

## 5. Consecuencias

- **Positivas:** estructura RACI real por ente, trazabilidad completa de
  transiciones, carga definitiva verificable, bloqueo de autoaprobación y
  corrección del montaje de middleware que bloqueaba `/captura/*`.
- **Negativas / impacto:** los cortes solo pueden cerrarse cuando todas sus
  capturas estén aprobadas; el flujo requiere que el administrador asigne al
  menos un coordinador por ente (los roles históricos se traducen, pero un
  coordinador distinto del operador debe existir para aprobar).
- **Riesgos:** la aprobación sigue siendo atribución de sesión, no firma
  PKI/certificado; la inmutabilidad aplicada por triggers no protege frente a
  un administrador con acceso directo al archivo SQLite.

## 6. Verificación

- `tests/security/ente-raci-workflow.test.ts`: asignación de roles, captura,
  edición, envío, observación, corrección, aprobación, bloqueo de autoaprobación,
  inmutabilidad de la captura aprobada, filtrado de bandeja, cierre de corte
  condicionado y auditoría.
- `tests/unit/ente-raci-permissions.test.ts`: permisos de captura, revisión,
  lectura y escritura con asignaciones múltiples, revocación y compatibilidad.
- `npx tsc --noEmit` · `npm test` · `npm run quality-gate` · `npm run build`.

## 7. Rollback

- Código: revertir los cambios de rutas, servicio y UI.
- Base de datos: las columnas y tablas nuevas son aditivas; las capturas
  existentes quedan en `BORRADOR`. Para un rollback completo puede eliminarse
  la versión `006_raci_ente_capture_workflow` de `schema_migrations` y recrear
  la base desde cero si no se requiere conservar las capturas del entorno.
