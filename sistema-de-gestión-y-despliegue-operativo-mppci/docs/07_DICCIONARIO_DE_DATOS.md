# 07 — Diccionario de Datos (Alias de Gobernanza)

**Fuente canónica:** [04_DICCIONARIO_DE_DATOS.md](04_DICCIONARIO_DE_DATOS.md)  
**Esquema fuente:** [03_ESQUEMA_BASE_DATOS_Y_MODELO.md](03_ESQUEMA_BASE_DATOS_Y_MODELO.md) y `backend/db/database.ts` (migraciones `001`–`007`).

> Este archivo existe para resolver la numeración de la estructura documental solicitada. **No duplica el diccionario canónico**; cualquier campo, tipo, restricción o dominio debe consultarse en `04_DICCIONARIO_DE_DATOS.md` y en el esquema SQLite real.

## 1. Resumen de tablas por migración

| Migración | Tablas |
|---|---|
| Base / `001_phase1_sessions_audit_seals` | `schema_migrations`, `system_state`, `cortes_semanales`, `registros_captura`, `valores_indicador`, `sellos_criptograficos`, `impact_incidents`, `usuarios_institucionales`, `sessions`, `audit_events` |
| `002_phase2_kpi_snapshots_cookie_ready` | `kpi_definitions` |
| `003_retire_ai_analysis` | Solo limpieza de datos de `system_state` |
| `004_preloaded_formalization_invites` | Columnas de invitación en `usuarios_institucionales` |
| `005_registration_requests` | `solicitudes_registro` |
| `006_raci_ente_capture_workflow` | `usuario_asignaciones_ente`, `captura_historial_estados` y columnas de flujo en `registros_captura` |
| `007_periodicidad_y_consolidado_mensual` | `periodos_captura`, `registros_captura_periodica`, `valores_indicador_periodica`, `consolidados_mensuales`, `consolidado_fuentes` |

## 2. Dominios
- **Gobernanza y seguridad:** `usuarios_institucionales`, `sessions`, `usuario_asignaciones_ente`, `solicitudes_registro`, `audit_events`, `schema_migrations`.
- **Operación y captura:** `cortes_semanales`, `periodos_captura`, `registros_captura`, `valores_indicador`, `registros_captura_periodica`, `valores_indicador_periodica`, `captura_historial_estados`.
- **Consolidación y refrendo:** `kpi_definitions`, `consolidados_mensuales`, `consolidado_fuentes`, `sellos_criptograficos`.
- **Tableros y estado:** `system_state`, `impact_incidents`.

## 3. Reglas de integridad clave
- `audit_events`, `captura_historial_estados`, `sellos_criptograficos` y consolidados/capturas aprobadas: inmutables por triggers.
- `registros_captura` y `registros_captura_periodica`: unicidad por corte/ente o tipo/fecha/ente; estados `BORRADOR`, `EN_REVISION`, `OBSERVADO`, `CORREGIDO`, `APROBADO`.
- `usuario_asignaciones_ente`: `UNIQUE(usuario_id, ente_id, rol_ente)`; revocación por `activo=0`.
- `consolidados_mensuales`: `UNIQUE(ente_id, ano, mes)`; aprobado inmutable.

## 4. Relación con otros documentos
- Campos y dominios: [04_DICCIONARIO_DE_DATOS.md](04_DICCIONARIO_DE_DATOS.md).
- Modelo relacional, triggers y migraciones: [03_ESQUEMA_BASE_DATOS_Y_MODELO.md](03_ESQUEMA_BASE_DATOS_Y_MODELO.md).
- Diagramas ERD: [diagrams/README.md](diagrams/README.md).
