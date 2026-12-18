# Diagramas Interactivos — SGDO-VSCC

Cada diagrama tiene **especificación JSON fuente** y **HTML interactivo autocontenido** (sin recursos externos obligatorios), con navegación (arrastrar, zoom +/− y restablecer), tema claro/oscuro, leyenda, metadatos y trazabilidad a archivos reales del repositorio.

**Fuentes comunes:** `backend/app.ts`, `backend/routes/*.ts`, `backend/services/*.ts`, `backend/db/database.ts`, `src/components/*.tsx`, `ARCHITECTURE.md`, `docs/INDICE_DOCUMENTACION.md`.

## Índice de diagramas

| # | Diagrama | JSON | HTML | Propósito |
|---|---|---|---|---|
| 1 | Arquitectura general | [arquitectura-general.json](arquitectura-general.json) | [arquitectura-general.html](arquitectura-general.html) | Visión por capas: usuario, SPA/PWA, API, servicios y SQLite local |
| 2 | C4 contenedores | [c4-contenedores.json](c4-contenedores.json) | [c4-contenedores.html](c4-contenedores.html) | Contenedores y componentes principales |
| 3 | Flujo operativo principal | [flujo-principal.json](flujo-principal.json) | [flujo-principal.html](flujo-principal.html) | Captura → revisión RACI → carga definitiva → cierre/consolidado/refrendo |
| 4 | Ciclo de vida del dato | [ciclo-vida-dato.json](ciclo-vida-dato.json) | [ciclo-vida-dato.html](ciclo-vida-dato.html) | Estados de captura y consolidado mensual, incluidos inmutables |
| 5 | Recorrido de usuario | [recorrido-usuario.json](recorrido-usuario.json) | [recorrido-usuario.html](recorrido-usuario.html) | Secuencia por roles, SPA, API y persistencia |
| 6 | Modelo conceptual ERD | [modelo-conceptual-erd.json](modelo-conceptual-erd.json) | [modelo-conceptual-erd.html](modelo-conceptual-erd.html) | Entidades de negocio y relaciones |
| 7 | Modelo lógico ERD | [modelo-logico-erd.json](modelo-logico-erd.json) | [modelo-logico-erd.html](modelo-logico-erd.html) | Entidades, PK/FK y cardinalidades |
| 8 | Modelo físico de datos | [modelo-datos-erd.json](modelo-datos-erd.json) | [modelo-datos-erd.html](modelo-datos-erd.html) | Tablas SQLite y columnas clave (columnas completas en `04_DICCIONARIO_DE_DATOS.md`) |
| 9 | Offline / PWA | [distribucion-offline-pwa.json](distribucion-offline-pwa.json) | [distribucion-offline-pwa.html](distribucion-offline-pwa.html) | Service Worker, IndexedDB y sincronización con API local |

## Aplicabilidad y diagramas no aplicables

| Diagrama solicitado | Estado | Justificación verificada |
|---|---|---|
| `sincronizacion-multinodo` | **NO APLICA** | Persistencia SQLite local mononodo en `backend/data/sgdo_soberano.db`; sin evidencia de clúster ni réplica multinodo |
| `distribucion-movil-twa` | **NO APLICA** | El cliente es SPA/PWA web con Service Worker; no hay proyecto TWA/Android/iOS en el repositorio |

## Nota de generación y verificación

- Los 9 diagramas fueron migrados a **Archify** (CLI v3.3.4) como especificaciones nativas (`architecture`, `workflow`, `lifecycle`, `sequence`, `erd` y `dataflow`).
- Cada par `<slug>.json` + `<slug>.html` se generó con `archify finalize --quality <standard|showcase> --json`; los nueve recibos reportaron `validate: pass`, `deliver: pass`, `check: pass` y `browser-check: pass`.
- Los HTML son artefactos autocontenidos de Archify con su visor interactivo (tema, navegación y detalles de nodos/relaciones). Los JSON conservan la especificación fuente y `meta.output`.
- Se retiraron los recibos laterales generados por Archify de `docs/diagrams/` para no contaminar el listado del visor documental; la evidencia queda registrada en `docs/11_BITACORA_AUDITORIA_Y_PROMPTS_SDD.md` y `docs/ACEPTACION_ENTREGA.md`.
- Validación complementaria: los 9 JSON parsean, los enlaces internos de `docs/` resuelven y `npx tsc --noEmit`, `npm test`, `npm run quality-gate` y `npm run build` permanecen en verde.

- Actualización 2026-12-18: Skill/CLI Archify actualizada de 3.3.4 a **3.3.5** (hash SHA-256 del artefacto verificado contra el manifiesto oficial); los 9 diagramas fueron regenerados con la nueva versión y volvieron a pasar `validate`, `deliver`, `check` y `browser-check`.

## Referencias
- [INDICE_DOCUMENTACION.md](../INDICE_DOCUMENTACION.md) · [03_ESQUEMA_BASE_DATOS_Y_MODELO.md](../03_ESQUEMA_BASE_DATOS_Y_MODELO.md) · [04_DICCIONARIO_DE_DATOS.md](../04_DICCIONARIO_DE_DATOS.md) · [ARCHITECTURE.md](../../ARCHITECTURE.md)
