# ADR-0013: Periodicidad Diaria, Semanal y Consolidado Mensual de Solo Lectura

**Fecha:** 2026-12-18
**Estado:** Aprobado
**Contexto Institucional:** Vicepresidencia Sectorial de Comunicación y Cultura (VSCC) — MIPPCI
**Autores:** Equipo de Arquitectura e Ingeniería de Software
**Relacionado:** ADR-0012 (RACI multi-usuario por ente), `docs/04_DICCIONARIO_DE_DATOS.md`

---

## 1. Contexto y Problema

El sistema solo persistía capturas semanales en `cortes_semanales` /
`registros_captura`. El formulario del ente mostraba filtros visuales por
frecuencia (`Diaria`, `Semanal`, `Mensual`) pero todos los indicadores se
guardaban como si fueran parte de un único corte semanal. No existía validación
de ventanas temporales en servidor ni un consolidado mensual derivado de
fuentes aprobadas.

## 2. Decisión

### 2.1 Calendario institucional

Zona horaria oficial: `America/Caracas` (VET, UTC-4).

| Periodo | Ventana de captura | Regla de servidor |
|---|---|---|
| `DIARIA` | Todos los días, solo la fecha en curso, hasta las 23:59 | Rechaza fechas pasadas (`FUERA_DE_VENTANA`) y futuras (`FECHA_FUTURA`) |
| `SEMANAL` | Únicamente los viernes, hasta las 23:59 | Rechaza cualquier día distinto de viernes con `403` |
| `MENSUAL_DIRECTA` | Únicamente el último viernes del mes, hasta las 23:59 | Rechaza otro viernes o un mes distinto al curso |

El reloj institucional se implementa en
`backend/services/periodCalendarService.ts`. En pruebas (`NODE_ENV=test`)
puede fijarse con `SGDO_TEST_NOW`; en producción usa la hora real.

### 2.2 Persistencia

La migración `007_periodicidad_y_consolidado_mensual` agrega de forma aditiva:

- `periodos_captura`: catálogo de periodos abiertos (`DIARIA`, `SEMANAL`,
  `MENSUAL_DIRECTA`) con `periodo_desde`, `periodo_hasta` y `fecha_limite`.
- `registros_captura_periodica` y `valores_indicador_periodica`: capturas
  diarias y mensuales directas, con el mismo flujo de estados RACI
  (`BORRADOR → EN_REVISION → OBSERVADO/CORREGIDO → APROBADO`) y triggers de
  inmutabilidad.
- `consolidados_mensuales`: instantánea persistida por ente/año/mes con
  `estado` (`GENERADO`, `APROBADO`), `payload_json`, `advertencias_json`,
  `semanas_fuente_json`, `fuentes_hash`, `hash_sha256`, `formula_version`,
  autor y fechas. Los aprobados son inmutables por trigger.
- `consolidado_fuentes`: trazabilidad de cada captura aprobada usada como
  fuente (semanal, diaria o mensual directa) con su hash.

Las capturas semanales históricas se conservan en `registros_captura` sin
migración destructiva.

### 2.3 Consolidación mensual y método por indicador

`backend/services/monthlyConsolidationService.ts` construye el consolidado
mensual a partir de:

- capturas semanales `APROBADO` de las semanas del mes (viernes del mes);
- capturas diarias `APROBADO` del mes;
- captura `MENSUAL_DIRECTA` `APROBADO` del mes para indicadores de frecuencia
  `Mensual`.

Cada indicador usa un método de agregación definido en
`src/utils/monthlyAggregation.ts`:

- `PROMEDIO` para tasas, porcentajes, índices y coeficientes;
- `SUMA` para volúmenes y producción;
- `ULTIMO_VALOR` / `MAXIMO` / `MINIMO` según corresponda;
- `DIRECTO` para indicadores con captura mensual directa.

Las semanas sin captura aprobada, días sin captura diaria aprobada e
indicadores esperados sin datos **no bloquean** la generación: se registran
como advertencias (`ALTA`, `MEDIA`, `INFO`) y el estado del consolidado pasa a
`INCOMPLETO`, `COMPLETO_CON_ADVERTENCIAS`, `COMPLETO` o `SIN_DATOS` según
corresponda.

### 2.4 Solo lectura y autorización

- `GET /api/v1/consolidados/mensuales` devuelve la vista consolidada en modo
  solo lectura (instantánea persistida o vista previa calculada).
- `POST /api/v1/consolidados/mensuales/generar` y `/aprobar` requieren
  `COORDINADOR_INDICADORES_ENTE` del ente (o apoyo global
  `SUPER_ADMIN`/`VICEMINISTRO`) y quedan auditados como
  `CONSOLIDADO_MENSUAL_GENERADO` y `CONSOLIDADO_MENSUAL_APROBADO`.
- No existe endpoint para editar valores del consolidado; una instantánea
  `APROBADO` no puede regenerarse ni modificarse.
- El formulario del último viernes incluye un bloque editable de indicadores
  `Mensual` (`MENSUAL_DIRECTA`), sujeto al mismo flujo RACI y a la
  aprobación del coordinador antes de ser usado como fuente.
- El formulario del viernes muestra además el resumen semanal de valores
  diarios aprobados (`GET /api/v1/captura/resumen-semanal`).

## 3. Endpoints nuevos

| Método y ruta | Descripción |
|---|---|
| `GET /api/v1/captura/calendario` | Fecha/hora institucional, ventana de las tres periodicidades y semanas del mes |
| `GET /api/v1/captura/resumen-semanal` | Resumen de indicadores diarios aprobados de la semana (solo lectura) |
| `POST /api/v1/captura/guardar` | Ampliado con `tipoPeriodo` (`DIARIA`, `SEMANAL`, `MENSUAL_DIRECTA`) y validación de ventana |
| `POST /api/v1/captura/enviar` / `revisar` | Soportan capturas semanales, diarias y mensuales directas |
| `GET /api/v1/captura/estado` / `bandeja` | Soportan `tipoPeriodo`, `fechaReferencia` y capturas periódicas |
| `GET /api/v1/consolidados/mensuales` | Vista mensual consolidada de solo lectura |
| `POST /api/v1/consolidados/mensuales/generar` | Genera instantánea con advertencias y fuentes |
| `POST /api/v1/consolidados/mensuales/aprobar` | Aprueba instantánea (inmutable) |

## 4. Frontend

- `EnteCaptureModule.tsx`:
  - muestra el calendario institucional y el estado de cada ventana;
  - pestaña **Diaria (Hoy · 23:59)** con indicadores de frecuencia `Diaria`;
  - pestaña **Semanal (Viernes)** bloqueada fuera del viernes, con resumen de
    valores diarios aprobados y bloque editable **Mensual directo** cuando es
    el último viernes del mes;
  - pestaña **Mensual (Consolidado · solo lectura)** con estado, advertencias,
    tabla de indicadores, método, valor consolidado, fuentes, fórmulas y hash;
  - los campos son de solo lectura si el usuario no es `OPERADOR_ENTE` del ente;
  - el coordinador puede generar y aprobar la instantánea mensual.
- `DataCaptureModule.tsx`: conserva el panel RACI semanal existente.

## 5. Consecuencias

- **Positivas:** periodicidad real validada en servidor, trazabilidad de
  fuentes, consolidado mensual reproducible e inmutable, advertencias sin
  bloquear la operación y compatibilidad con capturas semanales previas.
- **Negativas / impacto:** el cierre de corte semanal sigue exigiendo capturas
  `APROBADO`; el administrador debe asignar coordinadores por ente para
  completar el flujo. Los indicadores deben clasificarse en la matriz SCIC con
  su frecuencia correcta para elegir la fuente.
- **Riesgos:** la fórmula de consolidación por método es una regla
  determinista versionada (`CONS-MENSUAL-V1`); cualquier cambio metodológico
  oficial requerirá nueva versión de fórmula y regeneración de no aprobados.
  La inmutabilidad por triggers no protege frente a acceso directo al archivo
  SQLite.

## 6. Verificación

- `tests/unit/period-calendar.test.ts`: zona horaria, viernes, límite 23:59,
  fechas futuras/pasadas, último viernes, semanas del mes y métodos de
  agregación.
- `tests/security/periodic-capture-monthly.test.ts`: bloqueo semanal fuera del
  viernes, captura diaria con flujo RACI y resumen semanal, carga mensual
  directa el último viernes, consolidado con advertencias, generación,
  aprobación, inmutabilidad y auditoría.
- `tests/security/ente-raci-workflow.test.ts`: flujo RACI semanal con reloj de
  prueba fijado en viernes.
- `npx tsc --noEmit` · `npm test` (147 pruebas, 28 suites) ·
  `npm run quality-gate` · `npm run build`.

## 7. Rollback

- Código: revertir los cambios de rutas, servicios y componentes.
- Base de datos: las tablas y columnas de la migración `007` son aditivas; las
  capturas semanales existentes no se alteran. Para un rollback completo puede
  eliminarse la versión `007_periodicidad_y_consolidado_mensual` de
  `schema_migrations` y recrear la base si no se requiere conservar los datos
  periódicos del entorno.
