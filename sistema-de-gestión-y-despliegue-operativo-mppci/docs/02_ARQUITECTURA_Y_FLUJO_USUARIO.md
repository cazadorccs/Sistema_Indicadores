# 02 — Arquitectura y Flujo de Usuario (SGDO-VSCC)

**Fuentes verificadas:** `backend/app.ts`, `backend/routes/*.ts`, `backend/services/*.ts`, `backend/db/database.ts`, `src/App.tsx`, `src/components/*.tsx`, `src/utils/*.ts`, `ARCHITECTURE.md`, `docs/ARQUITECTURA_TRD.md`.

---

## 1. Vista de contenedores

```text
Navegador institucional (React 19 + Vite)
  ├─ SPA con etapas operativas y tableros especializados
  ├─ Service Worker (shell PWA sin caché de APIs autenticadas)
  └─ IndexedDB (borradores offline)
        │ HTTPS/HTTP local (cookies HttpOnly + CSRF / Bearer)
        ▼
Servidor Node 22 + Express 4 (server.ts → backend/app.ts)
  ├─ Rutas públicas: /health, /auth/login, formalización, registro
  ├─ Rutas autenticadas: captura, consolidados, cortes, tableros, alertas, auditoría, admin
  ├─ Middleware: authenticateToken, csrfProtection, requireRoles, requireModulePermission, rateLimit
  ├─ Servicios: token, sesión, auditoría, sellos, Merkle, RACI por ente, calendario, consolidación mensual
  └─ Persistencia: node:sqlite (SQLite WAL local)
        └─ backend/data/sgdo_soberano.db (no versionado)
```

Responsabilidades:
- **Frontend:** presentación, captura guiada, validaciones de UI, simulación de vistas, descarga/importación Excel, gráficos, geografía Leaflet y borradores offline.
- **Backend:** autenticación, autorización RBAC/RACI, reglas de negocio, idempotencia, inmutabilidad, auditoría y consolidación.
- **Persistencia:** esquema y migraciones integradas en `backend/db/database.ts` (`001`–`007`); ninguna dependencia de nube.

## 2. Flujo de datos principal

1. **Acceso:** login (`POST /api/v1/auth/login`) valida `scrypt`, crea sesión persistida `jti` y emite cookie `sgdo_session` (`HttpOnly`, `SameSite=Strict`; `Secure` según `COOKIE_SECURE`/HTTPS) + CSRF `sgdo_csrf`.
2. **Formalización (solo cuentas `PRECARGADO`):** usuario `PRECARGADO` recibe token temporal `scope=formalization`, verifica invitación HMAC o usa contraseña provisional y completa cédula/teléfono/foto; luego inicia sesión normal. Las solicitudes públicas aprobadas crean cuentas `ENROLADO` con la contraseña definida en la solicitud y no usan código. El dispositivo es informativo y no bloquea el login.
3. **Captura por ente:** operador RACI (`OPERADOR_ENTE`) registra borrador en `registros_captura` (semanal) o `registros_captura_periodica` (diaria/mensual directa) según calendario institucional.
4. **Revisión:** `POST /api/v1/captura/enviar` cambia a `EN_REVISION`; `COORDINADOR_INDICADORES_ENTE` aprueba u observa. El autor no puede revisar su captura.
5. **Cierre semanal:** `POST /api/v1/cortes/cerrar` exige todas las capturas del corte en `APROBADO` y usa `KpiService` para el snapshot.
6. **Consolidado mensual:** `GET/POST /api/v1/consolidados/mensuales*` derived de capturas aprobadas (semanales, diarias y mensual directa) con advertencias y fuentes.
7. **Refrendo:** `MINISTRO` refrenda corte `CERRADO`; `SealService` encadena `previous_seal_hash` + Merkle RFC 6962; sello y auditoría inmutables por triggers.
8. **Auditoría:** operaciones críticas escriben en `audit_events` con cadena de hashes append-only.

## 3. Periodicidad y calendario (regla de servidor)

| Tipo | Ventana | Persistencia | Ruta principal |
|---|---|---|---|
| `DIARIA` | Todos los días, solo fecha actual, hasta 23:59 `America/Caracas` | `registros_captura_periodica` | `POST /api/v1/captura/guardar` con `tipoPeriodo=DIARIA` |
| `SEMANAL` | Únicamente viernes hasta 23:59 | `registros_captura` + `cortes_semanales` | `POST /api/v1/captura/guardar` (`tipoPeriodo=SEMANAL` o legado) |
| `MENSUAL_DIRECTA` | Último viernes del mes hasta 23:59 | `registros_captura_periodica` | `POST /api/v1/captura/guardar` con `tipoPeriodo=MENSUAL_DIRECTA` |
| Consolidado mensual | Vista derivada de solo lectura | `consolidados_mensuales` + `consolidado_fuentes` | `GET /api/v1/consolidados/mensuales` |

## 4. Recorridos de usuario por rol

- **Operador de ente (R):** inicia sesión → etapa Captura → pestaña Diaria/Semanal/Mensual directa según ventana → carga variables → guarda borrador → envía a revisión. En el panel RACI consulta estado e historial.
- **Coordinador de indicadores del ente (C/A):** abre bandeja de revisión y panel de captura → aprueba u observa con comentario → en vista Mensual genera/aprueba instantánea consolidada.
- **Máxima autoridad del ente (I):** consulta estado, historial y consolidado mensual sin editar.
- **Auditor del ente / Auditor Contralor (C/I):** consulta trazabilidad, historial y verificación de cadena.
- **Ministro / Máxima Autoridad global:** tableros C-Level, refrendo semanal (`MINISTRO` exacto) y consulta de auditoría.
- **Super Administrador:** usuarios, asignaciones RACI por ente, solicitudes de registro, sesiones y parámetros; **no** hereda la firma ministerial.
- **Viceministro / Director General:** supervisión, apoyo operativo y cierre de cortes según permisos.

## 5. Integraciones

- **Excel:** importación/exportación (`xlsx`, `write-excel-file`, plantillas por ente con validaciones).
- **PDF:** generación con `jspdf` / `pdf-lib`.
- **Mapas:** Leaflet con teselas/recursos que deben revisarse para modo air-gapped.
- **Notificaciones:** despacho interno vía `POST /api/v1/notifications/dispatch`.
- **Geodatos:** shapefiles/GeoJSON locales en el repositorio.
- **Ollama local (opcional):** solo como revisor complementario de desarrollo; no forma parte del runtime de negocio.
- **Sin telemetría ni nube obligatoria.**

## 6. Offline / online, caché y recuperación

- Service Worker evita cachear `/api/*` autenticado; almacena shell estático.
- Borradores en IndexedDB (`src/utils/offlineStore.ts`) con sincronización al recuperar conexión contra `/api/v1/captura/guardar`; si la sesión expira, conserva borradores y reintenta.
- Estado del servidor es la fuente de verdad; no hay sincronización multinodo (NO APLICA).

## 7. Errores y observabilidad

- Respuestas JSON homogéneas `{ success: boolean, error?: string, message?: string }`; códigos HTTP `400/401/403/404/409/503/500`.
- No se implementa RFC 7807; se registra como brecha en `13_PLAN_DE_MEJORAS_Y_HOJA_DE_RUTA_TECNICA.md`.
- `GET /api/v1/audit/verify` valida cadena de auditoría; `SealService.verifyChain()` valida sellos.
- Hallazgos de auditoría previos: `docs/AUDITORIA_TECNICA_SGDO_VSCC.md`.

## 8. Referencias
- [ARCHITECTURE.md](../ARCHITECTURE.md) · [ARQUITECTURA_TRD.md](ARQUITECTURA_TRD.md) · [03_ESQUEMA_BASE_DATOS_Y_MODELO.md](03_ESQUEMA_BASE_DATOS_Y_MODELO.md) · [SEGURIDAD_ACCESOS.md](SEGURIDAD_ACCESOS.md) · [diagrams/README.md](diagrams/README.md)
