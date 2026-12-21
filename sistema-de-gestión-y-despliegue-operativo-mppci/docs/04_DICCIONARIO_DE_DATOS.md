# Catálogo y Diccionario de Datos del Sistema
## Sistema de Gestión y Despliegue Operativo (SGDO-VSCC)
**Documento:** `04_DICCIONARIO_DE_DATOS.md`  
**Referencia:** Catálogo SCIC (267 Indicadores Oficiales) y Tableros Especializados  

---

## 1. Macro-Indicadores Presidenciales (C-Level Executive)

| Código | Nombre del Indicador | Fórmula de Cálculo | Rango Óptimo | Unidad |
| :--- | :--- | :--- | :--- | :--- |
| **IEC** | Índice de Efectividad Comunicacional | Ponderado de alcance en Medios, Redes y Portales | >= 80.0 | % |
| **IRT** | Índice de Rendimiento de Transmisión | Promedio de operatividad TDA + Satelital + FM | >= 95.0 | % |
| **ICD** | Índice de Capacidad de Despliegue | Cobertura en los 335 Municipios del país | >= 70.0 | % |
| **EE** | Eficiencia Editorial | Balance de pases en vivo vs programados | >= 85.0 | % |
| **IBS** | Índice de Blindaje Situacional | Alertas tempranas resueltas antes de 2 horas | >= 90.0 | % |
| **TRMD** | Tasa de Respuesta a Matrices de Desinformación | Tiempo promedio de neutralización | < 45 | Minutos |
| **IAAE** | Índice de Audiencia y Alcance Efectivo | `(NE / NT) * 100` | >= 75.0 | % |
| **IVI** | Índice de Vulnerabilidad Informativa | `(1 - (RT / RM)) * 100` | < 25.0 | % |

---

## 2. Variables de Control Estándar y Periodicidad de Captura

| Campo | Tipo de Dato | Requerido | Descripción |
| :--- | :--- | :--- | :--- |
| `semanaEpidemiologica` | Entero (1..53) | Sí (Semanal) | Semana del calendario oficial epidemiológico / administrativo. |
| `fechaReferencia` | Fecha ISO / AAAA-MM | Sí (Diaria/Mensual) | Día de la captura diaria (`AAAA-MM-DD`) o mes de la captura mensual directa (`AAAA-MM`). |
| `fechaReporte` | Fecha ISO-8601 | Sí | Fecha de emisión formal del corte. |
| `enteAdscrito` | Texto (Enum) | Sí | Sigla oficial del Ente emisor (VTV, REDTV, CONATEL, etc.). |
| `responsableCarga` | Texto | Sí | Nombre y cargo del funcionario que valida la captura técnica. |
| `estadoCorte` | Enum | Sí | `BORRADOR`, `EN_REVISION`, `OBSERVADO`, `CORREGIDO`, `APROBADO`. |
| `idempotencyKey` | Hash / UUID | Sí | Token único para evitar sobreescritura accidental. |

### 2.1 Ventanas de Captura por Periodicidad

| Periodicidad | Ventana (America/Caracas) | Persistencia | Aprobación |
| :--- | :--- | :--- | :--- |
| **Diaria** | Todos los días, solo la fecha en curso, hasta 23:59 | `registros_captura_periodica` | RACI ente (operador captura / coordinador aprueba) |
| **Semanal** | Únicamente los viernes hasta 23:59 | `registros_captura` + `cortes_semanales` | RACI ente y cierre de corte |
| **Mensual directa** | Último viernes del mes hasta 23:59 | `registros_captura_periodica` | RACI ente |
| **Mensual consolidada** | Último viernes del mes; vista derivada de solo lectura | `consolidados_mensuales` + `consolidado_fuentes` | Coordinador del ente genera/aprueba instantánea |

Los métodos de consolidación mensual son `PROMEDIO`, `SUMA`, `ULTIMO_VALOR`,
`MAXIMO`, `MINIMO` y `DIRECTO` (indicadores de captura mensual directa). El
consolidado se genera aunque falten fuentes, registrando advertencias por
semanas o días sin captura aprobada y por indicadores sin datos.

---

## 3. Catálogo de Fórmulas SCIC Representativas

| Código | Denominación Técnica | Variables Involucradas | Algoritmo de Evaluación |
| :--- | :--- | :--- | :--- |
| **IAAE** | Alcance de Emisiones | `NE`: Emisiones efectivas<br>`NT`: Emisiones totales programadas | `(NE / NT) * 100` |
| **TECP** | Cobertura de Prensa | `MA`: Municipios alcanzados<br>`MC`: Municipios censados | `(MA / MC) * 100` |
| **RCVE** | Cobertura de Voz del Estado | `EE`: Estaciones operativas<br>`ES`: Estaciones asignadas | `(EE / ES) * 100` |
| **CAFM** | Cobertura Espectral FM | `FI`: Frecuencias inspeccionadas<br>`FT`: Frecuencias totales | `(FI / FT) * 100` |
| **ODNP** | Desviación Noticiosa de Prensa | `T_dif`: Tiempo de difusión<br>`T_rec`: Tiempo de recepción | `Math.max(0, T_dif - T_rec)` |
| **CPMS** | Cumplimiento en Redes | `CS`: Contenidos subidos<br>`CT`: Contenidos planificados | `(CS / CT) * 100` |

---

## 4. Diccionario físico de tablas SQLite (migraciones 001–007)

**Fuente:** `backend/db/database.ts`. La descripción relacional y triggers están en [03_ESQUEMA_BASE_DATOS_Y_MODELO.md](03_ESQUEMA_BASE_DATOS_Y_MODELO.md). Todas las tablas residen en `backend/data/sgdo_soberano.db` (SQLite WAL, `foreign_keys=ON`).

| Tabla | Columnas principales (PK/FK/UNIQUE/CHECK) | Dominio |
|---|---|---|
| `schema_migrations` | `version` PK, `applied_at` | Control de migraciones (001–007) |
| `system_state` | `key` PK, `value`, `updated_at` | Estado global (central_store_state) |
| `cortes_semanales` | `id` PK, `semana` 1–53, `ano` ≥2026, `estado` ABIERTO/CERRADO/REFRENDADO, `fecha_cierre`, `kpi_snapshot_json`, `kpi_formula_version`, `capture_count`, `created_at`, UNIQUE(semana,ano) | Corte semanal |
| `registros_captura` | `id` PK, `corte_id` FK, `ente_id`, `usuario_id`, `idempotency_key` UNIQUE, `audit_hash`, `payload_json`, `estado` BORRADOR/EN_REVISION/OBSERVADO/CORREGIDO/APROBADO, `enviado_por/at`, `revisado_por/at`, `observaciones`, `aprobado_por/at`, `version`, `created_at`, `updated_at`, UNIQUE(corte_id,ente_id) | Captura semanal + workflow |
| `valores_indicador` | `id` PK, `captura_id` FK ON DELETE CASCADE, `codigo_indicador`, `valor_calculado`, `variables_json`, `estatus_evaluacion` OPTIMO/ALERTA/CRITICO, UNIQUE(captura_id,codigo_indicador) | Valores de indicadores |
| `sellos_criptograficos` | `selloId` PK, `hashCompletoSha256` UNIQUE, `timestamp`, `semanaEpidemiologica`, `ministro`, `cedula`, `cargo`, `observaciones`, `estado`, `kpisSellados`, `merkleRoot`, `created_at`, `corte_id` UNIQUE, `sequence` UNIQUE, `previous_seal_hash`, `payload_hash`, `formato_version`, `firmante_id`, `kpis_json`, `payload_json` | Sellos ministeriales inmutables |
| `impact_incidents` | `id` PK, `triggerCode`, `categoria`, `severidad`, `titulo`, `descripcion`, `indicadorCodigo`, `valorActual`, `umbralDisparo`, `enteResponsable`, `destinatariosRaci`, `canalesNotificados`, `timestampDisparo`, `estado`, `accionRequerida`, `ackPor`, `ackTimestamp`, `timestampResolucion`, `escalado` | Alertas e incidentes |
| `usuarios_institucionales` | `id` PK, `cedula` UNIQUE, `nombre`, `apellido`, `email`, `telefono`, `telegram`, `ente_adscrito`, `cargo`, `dependencia`, `rol_sistema`, `raci_role`, `estado`, `nivel_acceso`, `permisos_modulos`, `estatus_enrolamiento` PRECARGADO/ENROLADO/BLOQUEADO, `password_hash/salt`, `bound_device_id/nombre`, `foto_perfil_url`, `recovery_code`, `recovery_token_exp`, `fecha_enrolamiento`, `ultimo_acceso`, `intentos_fallidos`, `avatar_bg`, `created_at`, `updated_at`, `formalization_invite_hash/exp/used_at` | Usuarios y formalización |
| `sessions` | `id` PK (jti), `user_id`, `scope` session/formalization, `created_at`, `expires_at`, `revoked_at`, `revoked_reason`, `last_seen_at`, `ip`, `user_agent` | Sesiones revocables |
| `audit_events` | `id` PK, `sequence` UNIQUE, `event_type`, `actor_id`, `actor_role`, `session_id`, `entity_type`, `entity_id`, `result`, `payload_json`, `previous_hash`, `event_hash` UNIQUE, `created_at` | Auditoría append-only |
| `kpi_definitions` | `code` PK, `name`, `formula_version`, `required`, `active`, `created_at` | Definiciones 8 KPIs |
| `solicitudes_registro` | `id` PK, `ente_adscrito`, `nombre`, `apellido`, `cedula`, `email`, `telefono`, `cargo`, `dependencia`, `estado` PENDIENTE/APROBADA/RECHAZADA, `motivo_rechazo`, `reviewed_by/at`, `password_hash/salt`, `created_at`, `updated_at` | Solicitudes públicas; al aprobar crean cuenta `ENROLADO` sin invitación |
| `usuario_asignaciones_ente` | `id` PK, `usuario_id` FK ON DELETE CASCADE, `ente_id`, `rol_ente` OPERADOR_ENTE/COORDINADOR_INDICADORES_ENTE/AUTORIDAD_ENTE/AUDITOR_ENTE, `activo`, `asignado_por`, `created_at`, `updated_at`, UNIQUE(usuario_id,ente_id,rol_ente) | RACI multi-usuario por ente |
| `captura_historial_estados` | `id` PK, `captura_id`, `estado_anterior`, `estado_nuevo`, `actor_id`, `actor_role`, `comentario`, `created_at` | Historial inmutable de transiciones |
| `periodos_captura` | `id` PK, `tipo` DIARIA/SEMANAL/MENSUAL_DIRECTA, `ano`, `mes`, `semana`, `fecha_referencia`, `periodo_desde`, `periodo_hasta`, `fecha_limite`, `created_at` | Catálogo de periodos |
| `registros_captura_periodica` | `id` PK, `tipo_periodo` DIARIA/MENSUAL_DIRECTA, `periodo_id`, `ente_id`, `fecha_referencia`, `periodo_desde`, `periodo_hasta`, `usuario_id`, `idempotency_key` UNIQUE, `audit_hash`, `payload_json`, `estado`, `version`, `enviado_por/at`, `revisado_por/at`, `observaciones`, `aprobado_por/at`, `created_at`, `updated_at`, UNIQUE(tipo_periodo,fecha_referencia,ente_id) | Captura diaria/mensual directa |
| `valores_indicador_periodica` | `id` PK, `captura_id` FK ON DELETE CASCADE, `codigo_indicador`, `valor_calculado`, `variables_json`, `estatus_evaluacion`, UNIQUE(captura_id,codigo_indicador) | Valores periódicos |
| `consolidados_mensuales` | `id` PK, `ente_id`, `ano`, `mes` 1–12, `estado` GENERADO/APROBADO, `formula_version`, `payload_json`, `advertencias_json`, `semanas_fuente_json`, `fuentes_hash`, `hash_sha256`, `generado_por/at`, `aprobado_por/at`, `version`, `created_at`, `updated_at`, UNIQUE(ente_id,ano,mes) | Consolidado mensual |
| `consolidado_fuentes` | `id` PK, `consolidado_id`, `tipo_fuente` SEMANAL/DIARIA/MENSUAL_DIRECTA, `captura_id`, `ente_id`, `fecha_referencia`, `semana`, `ano`, `estado_captura`, `hash_captura`, `created_at` | Fuentes trazables del consolidado |

### 4.1 Triggers e índices de integridad

- Inmutabilidad: `prevent_sellos_update/delete`, `prevent_audit_update/delete`, `prevent_captura_hist_update/delete`, `prevent_captura_update/delete_aprobada`, `prevent_valores_*_locked`, `prevent_periodica_update/delete_aprobada`, `prevent_valores_periodica_*_locked`, `prevent_consolidado_update/delete_aprobado`.
- Bloqueo de edición en revisión: `prevent_captura_payload_en_revision`, `prevent_periodica_payload_en_revision`.
- Bloqueo de corte cerrado: `prevent_captura_insert/update/delete_closed`.
- Índices únicos y de consulta: `idx_captura_ente`, `idx_captura_corte`, `idx_valores_cod`, `idx_audit_*`, `idx_sellos_corte_unique`, `idx_sellos_sequence_unique`, `idx_asig_*`, `idx_captura_periodica_*`, `idx_fuentes`.
