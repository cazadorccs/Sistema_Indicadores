# Backlog Secuencial de Tareas de Implementación
## Sistema de Gestión y Despliegue Operativo (SGDO-VSCC)
**Documento:** `TAREAS_IMPLEMENTACION.md`  
**Objetivo:** Plan de ejecución atómico y progresivo alineado a la Guía Maestra Institucional  
**Estado:** Fase 0 de contención de seguridad ejecutada; fases de endurecimiento y calidad pendientes.

---

## Estado General del Roadmap

```mermaid
pie title Avance del Roadmap
    "Fase 0: Contención de seguridad" : 20
    "Fase 1: Sesiones y auditoría" : 20
    "Fase 2: Soberanía, rendimiento y a11y" : 20
    "Fase 3: Persistencia y calidad" : 20
    "Fase 4: Verificación integral" : 20
```

> **Fase 0 (2026-12-08):** se eliminaron el auto-login, el login offline sin
> contraseña, la exposición de hashes/sales/OTP y las credenciales por defecto.
> Se protegieron las rutas operativas y administrativas, se deshabilitó la
> recuperación automática sin canal seguro, se aislaron las pruebas y se
> actualizó el Service Worker para no cachear APIs autenticadas.
>
> **No se declara el sistema listo para producción:** quedan pendientes las
> fases 2 a 4 descritas en `docs/AUDITORIA_TECNICA_SGDO_VSCC.md`.

---

## Fase 1: Sesiones Revocables, Auditoría Persistente y Refrendo Encadenado

- [x] Migración versionada `001_phase1_sessions_audit_seals`.
- [x] Tabla `sessions` y creación de sesión con `jti` en login/formalización.
- [x] Validación de sesión en middleware y revocación en logout.
- [x] Revocación de todas las sesiones al cambiar contraseña o re-enrolar.
- [x] Tabla `audit_events` con cadena de hashes y triggers append-only.
- [x] Registro de login, fallos, logout, formalización, capturas, cambios administrativos, cierre de corte y refrendo.
- [x] Endpoints `GET /api/v1/audit/events` y `GET /api/v1/audit/verify`.
- [x] Merkle RFC 6962 con división recursiva correcta.
- [x] Refrendo ligado a corte `CERRADO`, 8 KPIs, capturas y `previous_seal_hash`.
- [x] Transacción atómica para sello, estado del corte y auditoría.
- [x] Triggers de inmutabilidad de sellos y eventos.
- [x] Endpoint `POST /api/v1/cortes/cerrar` y control en el modal de refrendo.
- [x] Pruebas de revocación, auditoría, cadena de sellos y Merkle impar.

### Mitigaciones Fase 2 implementadas (2026-12-08)

- [x] Cookie de sesión `HttpOnly` + `SameSite=Strict` y CSRF de doble envío.
- [x] Frontend sin `sgdo_auth_token` en `localStorage`.
- [x] `KpiService` deriva los 8 KPIs desde `valores_indicador` del corte.
- [x] Cierre de corte con snapshot `kpi_snapshot_json`, versión y `capture_count`.
- [x] Bloqueo de capturas posteriores al cierre mediante triggers.
- [x] Sellos con `payload_json` y verificación que recalcula Merkle y hash.
- [x] Refrendo exclusivo de `MINISTRO`.
- [x] UI de auditoría persistida con verificación de cadena y exportación CSV escapada.
- [x] Consola de sesiones activas con revocación.
- [x] Limpieza de sesiones al inicio y cada 6 horas.

### Pendientes reales

- Fórmula metodológica oficial de los 8 KPIs (la V1 usa promedio simple).
- PKI institucional para firma digital no repudiable.
- Anclaje externo/WORM de la auditoría para resistencia ante acceso directo a SQLite.
- Pruebas E2E de navegador para el flujo de cookies/CSRF y consola de sesiones.
- Migración de toda la aplicación a `strict` y tipos React.

---

### Fase 1: Puertas de Calidad y Estandarización Documental (Completada con Éxito)
- [x] **T-1.1:** Creación del corpus documental institucional en `docs/` (`PRD.md`, `01_SRS.md`, `ARQUITECTURA_TRD.md`, `03_ESQUEMA_BD.md`, `04_DICCIONARIO.md`, `SEGURIDAD_ACCESOS.md`).
- [x] **T-1.2:** Creación de registro inicial de decisiones de arquitectura (`docs/adr/ADR-0001-adopcion-sqlite-y-node-test.md`).
- [x] **T-1.3:** Configuración del comando oficial `npm test` en `package.json` utilizando el ejecutor nativo de Node.js v22 con `tsx`.
- [x] **T-1.4:** Creación de suite unitaria de Fórmulas SCIC (`tests/unit/scic-formula.test.ts`).
- [x] **T-1.5:** Creación de suite unitaria de Integridad Criptográfica SHA-256 (`tests/unit/crypto-hash.test.ts`).
- [x] **T-1.6:** Creación de suite de Seguridad y Aislamiento RBAC (`tests/security/rbac-permissions.test.ts`).
- [x] **T-1.7:** Ejecución y verificación del 100% PASS en las suites automatizadas (15 tests en 3 suites).

---

### Fase 2: Persistencia Soberana SQLite y Modularización del Backend (Completada con Éxito)
- [x] **T-2.1:** Migración modular de `server.ts` hacia `backend/server.ts`, `backend/routes/`, `backend/controllers/` y `backend/services/`.
- [x] **T-2.2:** Creación del motor de persistencia SQLite local (`backend/db/database.ts` y `backend/db/sqliteStore.ts`) con tablas de cortes, capturas, indicadores y sellos.
- [x] **T-2.3:** Implementación de índices únicos para idempotencia en captura semanal (`UNIQUE(corte_id, ente_id)` y `idempotency_key UNIQUE`).
- [x] **T-2.4:** Pruebas de integración de persistencia ante reinicio del servicio con 100% PASS (19 tests en 4 suites).

---

### Fase 3: Seguridad Criptográfica y Trazabilidad Anti-repudio (Completada con Éxito)
- [x] **T-3.1:** Implementación del generador formal de Árboles de Merkle (RFC 6962) para auditoría de planillas e indicadores (`backend/services/merkleService.ts`).
- [x] **T-3.2:** Endpoints seguros de autenticación en backend (`/api/v1/auth/login`, `/api/v1/auth/session`, `/api/v1/auth/logout`) con tokens HMAC-SHA256 y expiración estricta (`backend/services/tokenService.ts`).
- [x] **T-3.3:** Middleware backend de autorización estricta RBAC por endpoint (`backend/middleware/authMiddleware.ts`).
- [x] **T-3.4:** Integración del formulario de inicio de sesión (`LoginModule.tsx`) con la API de autenticación y contingencia local-first.
- [x] **T-3.5:** Suite de pruebas automatizadas de seguridad criptográfica y verificación de árboles de Merkle con 100% PASS (29 tests en 6 suites).

---

### Fase 4: Resiliencia Offline-First y Búsqueda Instantánea Pinpointer (Completada con Éxito)
- [x] **T-4.1:** Configuración de Progressive Web App (PWA): `public/manifest.json` y Service Worker `public/sw.js` con estrategias diferenciadas (`CacheFirst` para activos estáticos locales y `NetworkFirst` con fallback fuera de línea para endpoints API).
- [x] **T-4.2:** Resiliencia y almacenamiento de borradores en IndexedDB local (`src/utils/offlineStore.ts`) con sincronización bidireccional automática al restablecer conectividad.
- [x] **T-4.3:** Buscador Spotlight universal en memoria `Ctrl+K Pinpointer` (`src/components/PinpointerModal.tsx`) con indexación instantánea (< 1ms) de los 267 indicadores oficiales SCIC, tableros especializados, entes adscritos y módulos operativos.
- [x] **T-4.4:** Suites de pruebas automatizadas para resiliencia offline (`tests/unit/offline-resilience.test.ts`) y búsqueda Pinpointer (`tests/unit/pinpointer-index.test.ts`) con 100% PASS (35 tests en 8 suites).

---

### Fase 5: Accesibilidad Universal (WCAG 2.2 AA) y Automatización de Calidad CI/CD (Completada con Éxito)
- [x] **T-5.1:** Auditoría y aseguramiento de contraste de color (mínimo 4.5:1), enlaces de salto (`#main-content`) y estilos universales para navegación por teclado (`:focus-visible` accesible) en `src/index.css` y `src/App.tsx`.
- [x] **T-5.2:** Adaptación de interfaces a usuarios con sensibilidad motriz y vestibular mediante soporte nativo `@media (prefers-reduced-motion: reduce)`.
- [x] **T-5.3:** Atributos semánticos ARIA en modales (`role="dialog"`, `aria-modal="true"`, `aria-labelledby`, `role="combobox"`, `role="listbox"`, `aria-live="polite"`).
- [x] **T-5.4:** Script de Puerta de Calidad Institucional (`scripts/quality_gate.js` y `npm run quality-gate`) para validación obligatoria previa a liberaciones (Tipado estricto + Tests + DB + Docs).
- [x] **T-5.5:** Pipeline de Integración Continua (CI/CD) para GitHub Actions (`.github/workflows/ci.yml`) configurado sobre Node.js v22 con control de calidad automatizado.

---

### Fase 6: Retiro del Análisis Asistido por IA (Completada con Éxito)
- [x] **T-6.1:** Eliminación de los modales de síntesis estratégica y contranarrativas, junto con sus botones y acciones en tableros, listas y mapas (`AIStrategicBriefModal.tsx`, `CounterNarrativeModal.tsx`).
- [x] **T-6.2:** Retiro de `backend/routes/intelligence.routes.ts` y `backend/services/heuristicService.ts`; las rutas `/intelligence/strategic-analysis`, `/intelligence/counter-narrative` y los alias `/gemini/*` responden `404`.
- [x] **T-6.3:** Separación del despacho de notificaciones en `backend/routes/notifications.routes.ts`, conservando autenticación y contrato funcional.
- [x] **T-6.4:** Actualización de arquitectura, metadatos, variables de entorno, descripciones de roles y ADR-0002 para reflejar el retiro sin prometer funciones inexistentes.

---

### Fase 7: Flujo Operativo por Etapas y Reserva del Tablero Especializado (Completada con Éxito)
- [x] **T-7.1:** Selector de tres etapas: Formularios Oficiales, Tablero Principal y Cumplimiento por Frecuencia SCIC (`OperationalStageNav.tsx`).
- [x] **T-7.2:** Etapa 1 enlazada a la captura parametrizada por ente y al checklist de indicadores, respetando la autorización de captura vigente.
- [x] **T-7.3:** Etapa 2 centrada en el mapa y el levantamiento operativo; el detalle ampliado queda colapsado por defecto.
- [x] **T-7.4:** Etapa 3 independiente para el cumplimiento por frecuencia SCIC, sin porcentajes simulados.
- [x] **T-7.5:** El Tablero de control especializado solo se muestra a la Máxima Autoridad; la navegación directa y el buscador Pinpointer bloquean el acceso a los demás perfiles.
- [x] **T-7.6:** Pruebas unitarias de acceso por etapa y actualización de la matriz RBAC y ADR-0003.

---

### Fase 8: Jerarquía de Vistas del Tablero Ministerial (Completada con Éxito)
- [x] **T-8.1:** El tablero C-Level se organiza en tres vistas: Resumen, Mapa y Áreas, con Resumen como vista inicial (`ExecutiveSinglePaneDashboard.tsx`).
- [x] **T-8.2:** El Resumen muestra estado del corte, hasta cuatro señales prioritarias, tres contingencias y el estado de refrendo; los ocho macroindicadores quedan en un bloque expandible.
- [x] **T-8.3:** La vista Mapa reutiliza `VenezuelaLeafletMap` con las mismas municipalidades, torres críticas y alertas del Tablero Principal, sin duplicar el mapa.
- [x] **T-8.4:** La vista Áreas conserva el acceso a Ciberdefensa, NOC, Digital y Medios, sin conceder permisos nuevos.
- [x] **T-8.5:** El Tablero Principal incorpora un acceso «Centro de Mando» visible solo para `MAXIMA_AUTORIDAD`; el menú lateral ordena el Centro de Mando primero.
- [x] **T-8.6:** Priorización de señales extraída a `src/utils/dashboardView.ts` y cubierta con pruebas unitarias (`tests/unit/dashboard-view.test.ts`).
- [x] **T-8.7:** Decisión registrada en `docs/adr/ADR-0004-jerarquia-vistas-tablero-ministerial.md`.

---

### Fase 9: Formalización de Cuentas Precargadas por Invitación (Completada con Éxito)
- [x] **T-9.1:** Migración aditiva `004_preloaded_formalization_invites` con hash, vencimiento y uso de la invitación.
- [x] **T-9.2:** Precarga de 8 cuentas de entes adscritos en estado `PRECARGADO`, sin contraseña ni fotografía y con cédula provisional `PENDIENTE-*`.
- [x] **T-9.3:** Códigos de invitación de un solo uso, HMAC-SHA256, vencimiento a 30 días y archivo local ignorado por Git.
- [x] **T-9.4:** Endpoint público `GET /api/v1/auth/preload/entes` limitado a `id`, nombre, apellido y cargo.
- [x] **T-9.5:** Endpoint `POST /api/v1/auth/preload/verify` con validación de estado, vigencia, uso y HMAC; emite sesión temporal `formalization` de 15 minutos.
- [x] **T-9.6:** Formalización extendida para capturar cédula, teléfono, cargo y dependencia; normaliza y rechaza cédulas duplicadas.
- [x] **T-9.7:** Interfaz de login con flujo ente → nombre → código y formulario de datos faltantes (`PreloadedFormalizationModal.tsx`, `FormalizationModal.tsx`).
- [x] **T-9.8:** Pruebas de código incorrecto, vencido, usado, cédula duplicada, cédula obligatoria y listado sin PII (`tests/security/preloaded-formalization.test.ts`).
- [x] **T-9.9:** Decisión y modelo de seguridad registrados en `docs/adr/ADR-0005-formalizacion-cuentas-precargadas.md` y `docs/SEGURIDAD_ACCESOS.md`.

---

### Fase 10: Registro Público de Cuentas No Precargadas con Aprobación (Completada con Éxito)
- [x] **T-10.1:** Migración aditiva `005_registration_requests` con la tabla `solicitudes_registro` y sus índices.
- [x] **T-10.2:** Catálogo backend de entes habilitados para registro, excluyendo despachos centrales y viceministerios (`backend/config/entes.ts`).
- [x] **T-10.3:** Endpoint público `GET /api/v1/auth/register/entes` con límite de 30 peticiones/minuto.
- [x] **T-10.4:** Endpoint público `POST /api/v1/auth/register-request` con validación de ente, cédula, correo, teléfono y duplicados; no crea cuenta ni acceso.
- [x] **T-10.5:** Endpoints administrativos de listado, aprobación y rechazo, protegidos por `SUPER_ADMIN` y CSRF.
- [x] **T-10.6:** Aprobación crea cuenta `ACTIVO` + `PRECARGADO`, deriva permisos del eje del ente y emite invitación de un solo uso.
- [x] **T-10.7:** La invitación aprobada se muestra una sola vez al administrador y se anexa al archivo local de invitaciones ignorado por Git.
- [x] **T-10.8:** Modal público de solicitud de registro en el login y bandeja **Solicitudes de Registro** en el panel de usuarios.
- [x] **T-10.9:** Pruebas de registro, duplicados, aprobación, doble aprobación, rechazo y filtro por estado (`tests/security/registration-requests.test.ts`).
- [x] **T-10.10:** Decisión registrada en `docs/adr/ADR-0006-registro-publico-con-aprobacion.md` y `docs/SEGURIDAD_ACCESOS.md`.

> **Actualización 2026-12-21 (ADR-0016):** el registro público ahora solicita contraseña (mínimo 10 caracteres, scrypt) y al aprobar crea una cuenta `ENROLADO` habilitada para iniciar sesión directamente, sin invitación. Los códigos de formalización quedan reservados a cuentas `PRECARGADO` (precargas existentes y altas directas de `SUPER_ADMIN`). El login ya no bloquea por dispositivo.

---

### Fase 11: Plantilla Excel Filtrada por Ente y Validación de Importación (Completada con Éxito)
- [x] **T-11.1:** Orden de hojas corregido a `Instrucciones_Uso`, `Variables_Control`, `Indicadores_Operativos`.
- [x] **T-11.2:** Plantilla generada desde `getIndicatorsForEnte(enteId)`, respetando el checklist oficial o personalizado del ente.
- [x] **T-11.3:** YVKE genera exactamente sus 11 indicadores: RAD-001, RAD-002, RAD-004, RAD-009, RAD-014, WEB-001, WEB-004, RED-001, RED-ENG, STR-001 y STR-002.
- [x] **T-11.4:** Columnas precargadas de código, indicador, eje, frecuencia, dimensión, fórmula, variables, tipo de dato y rango válido.
- [x] **T-11.5:** Variables_Control precargadas con ente, siglas, semana, fechas, responsable y contacto.
- [x] **T-11.6:** Validación de importación para códigos ajenos al ente, valores no numéricos y porcentajes fuera de 0 a 100.
- [x] **T-11.7:** Diferenciación entre celda vacía, número válido y texto inválido (`parseFlexibleNumberStrict`).
- [x] **T-11.8:** Persistencia de valores SCIC en `FullWeeklyReport.scicValues` y sincronización con `eje1Data` por código.
- [x] **T-11.9:** El modal de carga masiva permite seleccionar el ente (Super Admin) o lo fija al ente del usuario.
- [x] **T-11.10:** Pruebas de plantilla, orden de hojas, filtrado, validaciones y aplicación (`tests/unit/excel-template.test.ts`).
- [x] **T-11.11:** Decisión registrada en `docs/adr/ADR-0007-plantilla-excel-filtrada-por-ente.md`.

---

### Fase 12: Pestañas de Eje 1 Guiadas por el Checklist y Limpieza de Cabecera (Completada con Éxito)
- [x] **T-12.1:** Conteo de indicadores por subsección extraído a `src/utils/eje1SubsectionCounts.ts`.
- [x] **T-12.2:** Pestañas de Eje 1 muestran el contador de indicadores activos a la derecha.
- [x] **T-12.3:** Subsecciones sin indicadores quedan deshabilitadas y no se pueden seleccionar.
- [x] **T-12.4:** Si la subsección preferida está vacía, se selecciona la primera habilitada.
- [x] **T-12.5:** Ávila TV muestra 1.C = 4, 1.D = 4 y 1.E = 2; 1.A, 1.B y 1.F deshabilitadas.
- [x] **T-12.6:** YVKE muestra 1.B = 5, 1.D = 4 y 1.E = 2.
- [x] **T-12.7:** Eliminado el botón **Calculadora SCIC** de la cabecera de captura.
- [x] **T-12.8:** Eliminado el mensaje sobre módulos ocultos por política de seguridad.
- [x] **T-12.9:** Pruebas de conteo y primera subsección habilitada (`tests/unit/eje1-subsection-counts.test.ts`).
- [x] **T-12.10:** Decisión registrada en `docs/adr/ADR-0008-pestanas-eje1-por-checklist.md`.

---

### Fase 13: Validación Real de Celdas Excel y Bloqueo de Importación (Completada con Éxito)
- [x] **T-13.1:** Incorporadas `write-excel-file` y `@onparallel/write-excel-file-data-validation`.
- [x] **T-13.2:** Generador `.xlsx` con validaciones reales en Valor Logrado y Meta Semanal.
- [x] **T-13.3:** Reglas de porcentaje (0–100), entero (≥ 0) y decimal (≥ 0) por indicador.
- [x] **T-13.4:** Validación de semana epidemiológica (entero 1–53) en Variables_Control.
- [x] **T-13.5:** Carga diferida del generador validado para no aumentar el bundle principal.
- [x] **T-13.6:** Importador rechaza texto, negativos, porcentajes fuera de rango y decimales en enteros.
- [x] **T-13.7:** La validación usa el tipo inferido del catálogo SCIC, no la columna editable del archivo.
- [x] **T-13.8:** El botón “Aplicar y Cargar al Sistema” se bloquea mientras existan errores.
- [x] **T-13.9:** Pruebas del XML de validación y de los casos inválidos (`tests/unit/validated-excel-template.test.ts`, `tests/unit/excel-template.test.ts`).
- [x] **T-13.10:** Decisión registrada en `docs/adr/ADR-0009-validacion-real-celdas-excel.md`.

---

### Módulo Especial: Formalización Multi-Dispositivo de Beneficiarios y Recuperación de Contraseñas (Completada con Éxito)
- [x] **T-E.1:** Carga de fotografía del usuario con compatibilidad total multi-dispositivo: selección desde cámara web en vivo WebRTC, cámara rápida móvil (`capture="user"`) y selector de galería o archivo local (`PhotoCaptureModal.tsx`).
- [x] **T-E.2:** Hashing de contraseñas de alta seguridad con `scrypt` (RFC 7914, N=16384, r=8, p=1, sal aleatoria de 16 bytes y comparación `timingSafeEqual`) y vinculación criptográfica de dispositivo (`bound_device_id`).
- [x] **T-E.3:** Autoservicio de Recuperación de Contraseñas en dos pasos: Paso 1 con cotejo estricto de nómina oficial (Cédula + Correo/Teléfono) emitiendo código OTP de 6 dígitos y token temporal HMAC-SHA256 (15 min); Paso 2 con reasignación directa de contraseña y desbloqueo de cuenta (`PasswordRecoveryModal.tsx`).
- [x] **T-E.4:** Panel de Gestión Administrativa para Directores (`UserManagementPanel.tsx`): columna de formalización con badges (`PRECARGADO`, `ENROLADO`, `BLOQUEADO`), visualización de foto de perfil, etiqueta de dispositivo vinculado, modal de cambio manual de contraseña y acción para forzar re-enrolamiento.
- [x] **T-E.5:** Suites de pruebas automatizadas de seguridad criptográfica y persistencia SQLite (`tests/security/user-enrollment-crypto.test.ts`) con 43 pruebas en 11 suites con 100% PASS.

---

### Fase 14: Estructura RACI Multi-Usuario por Ente y Carga Definitiva (Completada con Éxito)
- [x] **T-14.1:** Migración `006_raci_ente_capture_workflow`: tablas `usuario_asignaciones_ente` y `captura_historial_estados`, columnas de flujo en `registros_captura` y triggers de inmutabilidad.
- [x] **T-14.2:** Servicio `backend/services/enteRoleService.ts` con roles `OPERADOR_ENTE` (R), `COORDINADOR_INDICADORES_ENTE` (C/A), `AUTORIDAD_ENTE` (I) y `AUDITOR_ENTE` (C/I), con asignación por ente y traducción de roles históricos.
- [x] **T-14.3:** Endpoints `/api/v1/captura/guardar`, `/captura/enviar`, `/captura/revisar`, `/captura/estado` y `/captura/bandeja` con autorización RACI en servidor y bloqueo de autoaprobación.
- [x] **T-14.4:** Endpoints administrativos `/api/v1/admin/ente-assignments` (listar, asignar, revocar) restringidos a `SUPER_ADMIN` con CSRF y auditoría.
- [x] **T-14.5:** Cierre de corte condicionado a que todas las capturas del corte estén `APROBADO`.
- [x] **T-14.6:** Panel `CapturaWorkflowPanel.tsx` integrado en `DataCaptureModule.tsx` con estados, historial, envío, aprobación/observación y bandeja de revisión.
- [x] **T-14.7:** Pestaña **Asignaciones RACI por Ente** en `UserManagementPanel.tsx` para asignar y revocar roles por ente.
- [x] **T-14.8:** Corrección del montaje de middleware en `backend/app.ts`: `requireRoles` de auditoría y cortes se declara por ruta para no bloquear `/api/v1/captura/*`.
- [x] **T-14.9:** Pruebas `tests/security/ente-raci-workflow.test.ts` y `tests/unit/ente-raci-permissions.test.ts`.
- [x] **T-14.10:** Decisión y contratos registrados en `docs/adr/ADR-0012-estructura-raci-multi-usuario-por-ente.md` y `docs/SEGURIDAD_ACCESOS.md` §9.

---

### Fase 15: Periodicidad Diaria, Semanal y Consolidado Mensual (Completada con Éxito)
- [x] **T-15.1:** Servicio de calendario institucional `periodCalendarService.ts` con zona `America/Caracas`, regla viernes hasta 23:59, captura diaria del día en curso, último viernes mensual y semanas del mes.
- [x] **T-15.2:** Migración `007_periodicidad_y_consolidado_mensual`: tablas `periodos_captura`, `registros_captura_periodica`, `valores_indicador_periodica`, `consolidados_mensuales`, `consolidado_fuentes` y triggers de inmutabilidad.
- [x] **T-15.3:** Flujo RACI reutilizado para capturas `DIARIA` y `MENSUAL_DIRECTA` (guardar, enviar, revisar, estado, bandeja) con separación de funciones.
- [x] **T-15.4:** Endpoints `GET /captura/calendario` y `GET /captura/resumen-semanal`; `POST /captura/guardar` ampliado con `tipoPeriodo` y validación de ventana en servidor.
- [x] **T-15.5:** Servicio `monthlyConsolidationService.ts` y utilidad `monthlyAggregation.ts` con métodos `PROMEDIO`, `SUMA`, `ULTIMO_VALOR`, `MAXIMO`, `MINIMO` y `DIRECTO`.
- [x] **T-15.6:** Endpoints de consolidado mensual de solo lectura: `GET /consolidados/mensuales`, `POST /generar` y `POST /aprobar` con advertencias, fuentes, hashes y auditoría.
- [x] **T-15.7:** Formulario `EnteCaptureModule.tsx`: pestañas Diaria (hoy), Semanal (viernes), bloque mensual directo el último viernes y vista Mensual consolidada de solo lectura con advertencias, métodos y fórmulas.
- [x] **T-15.8:** Pruebas `tests/unit/period-calendar.test.ts` y `tests/security/periodic-capture-monthly.test.ts`; reloj de prueba fijado en `tests/security/ente-raci-workflow.test.ts`.
- [x] **T-15.9:** Documentación en `docs/adr/ADR-0013-periodicidad-diaria-semanal-y-consolidado-mensual.md`, `docs/SEGURIDAD_ACCESOS.md` §10 y `docs/04_DICCIONARIO_DE_DATOS.md`.
- [x] **T-15.10:** Portal documental servido en `/docs` con acceso exclusivo `SUPER_ADMIN` y botón **Documentación Institucional** en el menú lateral debajo de Gestión de Usuarios; prueba `tests/security/docs-access.test.ts`.
- [x] **T-15.11:** Visor documental integrado en la SPA (`docs.routes.ts` + `DocsViewer.tsx`): `GET /api/v1/docs/list` y `GET /api/v1/docs/file` solo `SUPER_ADMIN`, render Markdown seguro, navegación entre documentos y bloqueo de path traversal.
- [x] **T-15.12:** Vista inicial del visor documental con la portada nativa de `docs/index.html` (Constitución, Mapa y Estado), apertura de documentos en la disposición actual del visor y botón **Volver** al portal.

---

### Fase 16: Entrega Operativa — Login sin Dispositivo y Registro Público Directo (Completada con Éxito)
- [x] **T-16.1:** Login sin bloqueo por dispositivo: eliminada la comparación de `bound_device_id` que devolvía `403 Dispositivo no autorizado` (`backend/routes/auth.routes.ts`).
- [x] **T-16.2:** `boundDeviceId` opcional en formalización y en login; el dispositivo queda como dato informativo.
- [x] **T-16.3:** Códigos de formalización reservados a cuentas `PRECARGADO` (precargas existentes y altas de `SUPER_ADMIN`); códigos existentes conservados.
- [x] **T-16.4:** Solicitud pública con contraseña y confirmación (mínimo 10) en `RegistrationRequestModal.tsx`.
- [x] **T-16.5:** Migración aditiva `008_registration_request_passwords` con `password_hash` y `password_salt` en `solicitudes_registro`.
- [x] **T-16.6:** Aprobación de solicitud pública crea cuenta `ACTIVO` + `ENROLADO` con scrypt, sin invitación ni CSV; el listado administrativo no expone hashes/sales.
- [x] **T-16.7:** Pruebas `tests/security/login-without-device-binding.test.ts` y `tests/security/registration-requests.test.ts`; suite total 165 pruebas / 31 suites.
- [x] **T-16.9:** Verificación de que un `SUPER_ADMIN` puede crear otro `SUPER_ADMIN`, formalizarlo, iniciar sesión y crear nuevos usuarios `SUPER_ADMIN` (`tests/security/admin-user-creation.test.ts`).
- [x] **T-16.8:** Documentación y decisión en `docs/adr/ADR-0016-login-sin-dispositivo-y-registro-publico-directo.md`, `SEGURIDAD_ACCESOS.md`, OpenAPI y manuales.

---

### Fase 17: Edición Persistente de Usuarios y Validación de Fotografía (Completada con Éxito)
- [x] **T-17.1:** Endpoint `PUT /api/v1/admin/users/:userId` (SUPER_ADMIN + CSRF) y método `SqliteStore.adminUpdateUser`.
- [x] **T-17.2:** Persistencia de datos, ente, rol de sistema, rol RACI, estado, nivel de acceso y permisos por módulo.
- [x] **T-17.3:** Revocación de sesiones del usuario editado al cambiar atributos de seguridad y auditoría `USER_UPDATED_BY_ADMIN`/`USER_UPDATE_BY_ADMIN_REJECTED`.
- [x] **T-17.4:** Protección contra autoprivilegio y contra dejar el sistema sin `SUPER_ADMIN` activo.
- [x] **T-17.5:** Modal **Editar Usuario y Permisos** conectado al endpoint y actualización del directorio desde la respuesta del servidor.
- [x] **T-17.6:** Validación `isValidProfileImageUrl()` en `src/utils/profileImage.ts`; fotos inválidas muestran avatar de iniciales sin `ERR_INVALID_URL`.
- [x] **T-17.7:** Pruebas `tests/security/admin-user-creation.test.ts` y `tests/unit/profile-image.test.ts`; suite total 169 pruebas / 32 suites.
- [x] **T-17.8:** Decisión registrada en `docs/adr/ADR-0017-edicion-persistente-de-usuarios.md`, OpenAPI y manuales.
