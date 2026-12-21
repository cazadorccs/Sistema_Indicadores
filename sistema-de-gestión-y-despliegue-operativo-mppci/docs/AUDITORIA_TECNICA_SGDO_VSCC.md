# Auditoría Técnica Integral — SGDO-VSCC

**Sistema:** Sistema de Gestión y Despliegue Operativo (SGDO-VSCC)  
**Entidad:** Vicepresidencia Sectorial de Comunicación y Cultura (VSCC) — MPPCI  
**Fecha de evaluación:** 2026-12-08  
**Ámbito:** Código fuente, documentación institucional, ADRs, seguridad, rendimiento, accesibilidad, mejores prácticas, SEO y calidad de pruebas.  
**Base documental revisada:** `README.md`, `ARCHITECTURE.md`, `docs/PRD.md`, `docs/01_ESPECIFICACION_REQUISITOS_SRS.md`, `docs/ARQUITECTURA_TRD.md`, `docs/03_ESQUEMA_BASE_DATOS_Y_MODELO.md`, `docs/SEGURIDAD_ACCESOS.md`, `docs/TAREAS_IMPLEMENTACION.md`, `docs/adr/ADR-0001-adopcion-sqlite-y-node-test.md`.

**Skills aplicadas:** `web-quality-audit`, `accessibility`, `best-practices`, `performance`, `core-web-vitals`, `seo`.

> **Nota de actualización (2026-12-21):** esta auditoría describe el estado del 2026-12-08 y se conserva como evidencia histórica. Las correcciones posteriores están registradas en los ADRs 0012–0016 y en [11_BITACORA_AUDITORIA_Y_PROMPTS_SDD.md](11_BITACORA_AUDITORIA_Y_PROMPTS_SDD.md). En particular, el bloqueo por `bound_device_id` fue retirado por [ADR-0016](adr/ADR-0016-login-sin-dispositivo-y-registro-publico-directo.md): el dispositivo queda como dato informativo y no bloquea el login.

---

## 1. Resumen ejecutivo

El SGDO-VSCC cuenta con una base técnica valiosa: React 19 + TypeScript, backend modular con Express, SQLite en modo WAL, `scrypt` con `timingSafeEqual`, tokens HMAC con expiración, árbol de Merkle con separación de dominios, suite de pruebas con `node:test`, documentación institucional y pipeline CI.

Sin embargo, **el sistema no está listo para producción ni para un despliegue institucional real**. Se identificaron:

- **3 bypass de autenticación** (auto-login, login offline sin contraseña y endpoints administrativos abiertos).
- **RBAC inexistente en el servidor**: solo `/auth/session` valida token; el resto de rutas operativas y administrativas están abiertas.
- **Exposición de hashes, sales, códigos OTP y datos personales** a través de endpoints sin autenticación.
- **Contradicciones directas con la documentación**: se declara “air-gapped”, “RBAC estricto por endpoint”, “RFC 6962” e “inmutabilidad”, pero el código no lo cumple.
- **Riesgos de integridad**: el refrendo ministerial no está autenticado, no encadena sellos y no incluye los 8 macroindicadores.
- **Deuda de rendimiento y accesibilidad**: bundle inicial de 1,7 MB gzip, GeoJSON de más de 120.000 líneas, formularios sin labels asociados y modales sin gestión de foco.

**Prioridad absoluta:** ejecutar la Fase 0 del plan de mejora (contención de seguridad) antes de cualquier otra optimización.

---

## 2. Alcance y método

### 2.1. Comprobaciones ejecutadas

| Comprobación | Resultado |
|---|---|
| `npx tsc --noEmit` | Pasa, pero el `tsconfig.json` **no tiene `strict: true`**; el “tipado estricto” declarado no es real. |
| `npm audit --omit=dev` | **1 vulnerabilidad alta**: `dompurify <= 3.4.18`, transitiva de `jspdf@4.2.1` (instalada `3.4.17`). |
| Bundle de producción | `dist/assets/index-*.js` = **5.551,5 KB sin comprimir**, **1.712,4 KB gzip**, **1.230,8 KB brotli**. |
| `npm test` | **No ejecutado** para no alterar la base de datos real `backend/data/sgdo_soberano.db`. Por inspección se confirmó que la suite escribe sobre ella y modifica credenciales de usuarios seed. |
| Inspección de código | Backend, frontend, service worker, pruebas, scripts de calidad, configuración y documentación. |

### 2.2. Fortalezas identificadas

- Uso correcto de `scrypt` (N=16384, r=8, p=1, keylen=64) con sal aleatoria de 16 bytes y comparación `timingSafeEqual`.
- Tokens HMAC-SHA256 con expiración y comparación en tiempo constante.
- SQLite con WAL, `foreign_keys = ON` y restricciones `UNIQUE` para idempotencia.
- Separación de dominios `0x00`/`0x01` en el árbol de Merkle.
- Enlace de salto accesible, `:focus-visible`, `prefers-reduced-motion` y algunos `aria-live`.
- Estructura documental y de pruebas considerable para un proyecto institucional.

---

## 3. Hallazgos críticos (P0)

### C1. La aplicación arranca autenticada como SUPER_ADMIN

**Evidencia:** `src/App.tsx:103`

```ts
const [currentUser, setCurrentUser] = useState<UserAccount | null>(INITIAL_USERS[0]);
```

`INITIAL_USERS[0]` es `USR-001` (Sahib Franco, `SUPER_ADMIN`). La pantalla de login solo se muestra si `currentUser` es `null` (`App.tsx:510`). Por tanto, **cualquiera que abra la URL entra directamente como superadministrador**, sin credenciales.

**Impacto:** bypass total de autenticación. Invalida cualquier control RBAC posterior.

**Corrección:** inicializar en `null`; restaurar sesión solo si existe un token válido y `/api/v1/auth/session` lo confirma; si no, mostrar login. En logout, borrar el token y llamar a un endpoint real de revocación.

---

### C2. Login offline que acepta cualquier identificador sin contraseña

**Evidencia:** `src/components/LoginModule.tsx:94-133`

Si `fetch` falla o el backend responde cualquier cosa distinta de 401, el cliente busca al usuario en `INITIAL_USERS` por cédula, email, nombre, ente o incluso `admin`/`ministro`, y llama a `onLogin(foundUser)` **sin verificar la contraseña**:

```ts
} catch {
  // Fallback soberano Local-First (Offline)
}
const foundUser = INITIAL_USERS.find(...);
if (!foundUser) { ... }
setTimeout(() => onLogin(foundUser), 250);
```

**Impacto:** con el servidor caído, o provocando un error 500, se puede entrar como cualquier usuario. Es un segundo bypass de autenticación.

**Corrección:** eliminar el fallback de autenticación por identificador. Para operación offline, usar únicamente una sesión local previamente emitida y firmada, con expiración y verificación criptográfica; nunca autenticar solo con cédula/email.

---

### C3. El RBAC del backend no está aplicado: solo `/auth/session` está protegido

**Evidencia:** `backend/middleware/authMiddleware.ts` define `authenticateToken`, `requireRoles` y `requireModulePermission`, pero el único uso real es `backend/routes/auth.routes.ts:255`:

```ts
authRouter.get(['/auth/session', ...], authenticateToken, ...)
```

`requireRoles` y `requireModulePermission` **no se usan en ningún endpoint**. Rutas abiertas:

- `POST /api/captura/guardar`
- `POST /api/dashboards/*` (crear amenazas, neutralizar, refrendar, registrar producción, etc.)
- `POST /api/alerts/*`
- `GET/POST /api/admin/users*`
- `POST /api/notifications/dispatch`
- `POST /api/intelligence/*`

**Impacto:** cualquier usuario no autenticado puede modificar tableros, capturas, alertas, usuarios y sellos ministeriales. La matriz RBAC de `docs/SEGURIDAD_ACCESOS.md` es solo decorativa en el servidor.

**Corrección:** aplicar `authenticateToken` globalmente a `/api/v1` salvo rutas públicas (`login`, `formalize`, `recovery`, `health`, verificación Merkle pública si se desea), y añadir `requireRoles`/`requireModulePermission` por endpoint. Añadir tests de integración con `supertest`.

---

### C4. Cadena de toma de control de cuentas y fuga de hashes/sales/OTP

**Evidencia:**

- `GET /api/v1/admin/users` (`backend/routes/auth.routes.ts:201`) devuelve `SqliteStore.getUsuarios()`.
- `getUsuarios()` hace `SELECT *` y `...r` (`backend/db/sqliteStore.ts:552-566`), por lo que expone `password_hash`, `password_salt`, `recovery_code`, `recovery_token_exp`, cédula, email y teléfono.
- `POST /api/v1/admin/users/set-password` (`auth.routes.ts:213`) permite cambiar la contraseña de cualquier `userId` sin autenticación.
- `POST /api/v1/auth/formalize` (`auth.routes.ts:91`) permite formalizar/enrolar cualquier `userId` con una contraseña y dispositivo nuevos, sin autenticación.
- `POST /api/v1/auth/recovery/request` y `/recovery/reset` permiten recuperar cualquier cuenta con datos que el propio endpoint de usuarios expone.

**Cadena de ataque típica:**

1. `GET /api/v1/admin/users` → obtiene todos los usuarios y sus datos.
2. `POST /api/v1/admin/users/set-password` con el `userId` del SUPER_ADMIN → fija una contraseña arbitraria.
3. `POST /api/v1/auth/login` → entra como SUPER_ADMIN.

**Impacto:** compromiso total del sistema sin credenciales previas.

**Corrección:**

- Crear un DTO público de usuario que excluya `password_hash`, `password_salt`, `recovery_code` y `recovery_token_exp`.
- Proteger y auditar todos los endpoints `/admin/*`.
- Invalidar sesiones al cambiar contraseña o rol.
- No permitir `formalize` sobre usuarios ya enrolados sin autorización.
- Rate limiting y bloqueo por intentos fallidos.

---

### C5. Credenciales por defecto y datos personales versionados

**Evidencia:**

- `backend/db/sqliteStore.ts:504` crea el SUPER_ADMIN con contraseña `admin123`.
- `backend/db/sqliteStore.ts:512` crea el MINISTRO con `mppci2026`.
- `src/data/usersData.ts:218` contiene nombres, cédulas, emails y teléfonos reales/aparentemente reales.
- `usuarios.md:5` publica las contraseñas y afirma que “el sistema admite cualquier contraseña” en desarrollo; lista cédulas y claves de todos los usuarios.

**Impacto:** credenciales conocidas, datos personales expuestos y riesgo de reutilización en producción. Es un problema de seguridad y de protección de datos.

**Corrección:** eliminar seeds con contraseñas fijas, sustituir los datos por datos sintéticos, crear el primer administrador mediante un proceso de bootstrap seguro (variable de entorno o CLI), rotar credenciales, borrar `usuarios.md` del repositorio y añadir detección de secretos/PII en CI.

---

### C6. Recuperación de contraseña insegura por diseño

**Evidencia:**

- `backend/db/sqliteStore.ts:697` devuelve `recoveryCode` en la respuesta HTTP.
- `backend/routes/auth.routes.ts:159` propaga ese `recoveryCode` al cliente.
- `src/components/PasswordRecoveryModal.tsx:70` lo **auto-rellena** en el formulario.
- `backend/db/sqliteStore.ts:676` valida el teléfono con `phoneClean.includes(inputPhoneClean)`, es decir, acepta coincidencias parciales.
- No hay límite de intentos, rate limiting ni bloqueo; los mensajes distinguen “cédula no encontrada” de “contacto no coincide”.

**Impacto:** cualquiera que conozca la cédula y el email/teléfono puede resetear la contraseña. El OTP no aporta segundo factor porque se entrega al mismo cliente que lo solicita.

**Corrección:** enviar el OTP por un canal fuera de banda (SMS/email corporativo), almacenarlo hasheado, comparación en tiempo constante, caducidad, un solo uso, límite de intentos, respuestas genéricas y auditoría.

---

### C7. La vinculación de dispositivo no bloquea el acceso

**Evidencia:** `backend/routes/auth.routes.ts:53-60`

```ts
let deviceMatch = true;
if (user.estatus_enrolamiento === 'ENROLADO' && user.bound_device_id) {
  if (boundDeviceId && boundDeviceId !== user.bound_device_id) {
    deviceMatch = false;
    console.warn(...);
  }
}
```

Aunque `deviceMatch` sea `false`, el token se emite igualmente. La “vinculación criptográfica de dispositivo” es solo una advertencia en consola.

**Corrección:** devolver 403 y exigir re-enrolamiento o aprobación administrativa; registrar el intento en auditoría.

> **Estado vigente (2026-12-21):** por [ADR-0016](adr/ADR-0016-login-sin-dispositivo-y-registro-publico-directo.md) se decidió lo contrario para la entrega operativa: el bloqueo por dispositivo fue retirado del login y el `bound_device_id` es informativo. El login valida contraseña, estado de cuenta y sesión; ver [SEGURIDAD_ACCESOS.md](SEGURIDAD_ACCESOS.md).

---

### C8. El refrendo ministerial no es autenticado ni realmente inmutable

**Evidencia:**

- `backend/routes/dashboards.routes.ts:86` expone `POST /dashboards/c-level/refrendo-ministerial` sin autenticación.
- `backend/services/dashboardsService.ts:281-338` genera el sello con solo 4 KPIs (`IEC`, `IRT`, `ICD`, `EE`), no con los 8 macroindicadores que exige el SRS.
- No incluye el hash del sello anterior: no hay cadena de sellos, solo registros independientes.
- La tabla `sellos_criptograficos` no tiene triggers ni restricciones que impidan `UPDATE`/`DELETE`.
- El cliente envía `firmante` y `comentarios` (`src/components/dashboards/ExecutiveSinglePaneDashboard.tsx:117-123`), pero el backend espera `ministroNombre` y `observaciones`; los datos del firmante se ignoran y se usa un valor por defecto.
- Cualquiera puede invocar el endpoint y “refrendar” en nombre del ministro.

**Impacto:** el sello SHA-256/Merkle no garantiza no repudio ni inmutabilidad real.

**Corrección:** exigir rol `MINISTRO` o `SUPER_ADMIN`, derivar el firmante del token, incluir los 8 KPIs + `merkleRoot` + `previousSealHash`, y hacer la tabla append-only mediante triggers/permisos. Añadir verificación de cadena.

---

### C9. El Service Worker cachea datos sensibles y respuestas de API

**Evidencia:** `public/sw.js:53-83`

El SW cachea **todas** las peticiones GET a `/api/*` en `CacheStorage`, incluyendo dashboards y potencialmente `/admin/users`, y las sirve offline incluso después de cerrar sesión. Además, ante un fallo de red devuelve un `200` con un JSON de “modo desconectado”.

**Impacto:** en terminales compartidas, cualquier persona puede recuperar datos sensibles desde la caché del navegador. También se ocultan fallos reales del backend como si fueran éxitos.

**Corrección:** no cachear APIs autenticadas; usar `Cache-Control: no-store`; purgar cachés en logout; cachear solo el shell estático; devolver códigos de error coherentes.

---

## 4. Hallazgos altos (P1)

| ID | Hallazgo | Evidencia | Mejora |
|---|---|---|---|
| A1 | **Soberanía contradicha por dependencias externas** | Google Fonts y `unpkg` en `index.html:15-18`; teselas CARTO/OSM/Esri en `VenezuelaLeafletMap.tsx:59-82`; fallback a `share.google` en `MippciLogo.tsx:22-23` | Autoalojar fuentes/CSS, usar teselas locales o GeoJSON vectorial, eliminar fallback externo. Sin esto no se puede afirmar “air-gapped”. |
| A2 | **Bundle inicial enorme** | 5.551 KB raw / 1.712 KB gzip; GeoJSON de 52.659 y 71.047 líneas; dashboards importados estáticamente en `App.tsx:40-70` | `React.lazy` por dashboard, `import()` dinámico, TopoJSON, `manualChunks`, cargar GeoJSON bajo demanda. Objetivo <300 KB gzip inicial. |
| A3 | **Merkle no cumple RFC 6962** | `backend/services/merkleService.ts:42-50` duplica el último nodo cuando hay número impar; RFC 6962 promueve la hoja/nodo impar sin duplicarlo | Implementar la promoción correcta y validar contra vectores de prueba RFC 6962. Si se mantiene la variante actual, renombrarla y no declarar cumplimiento RFC. |
| A4 | **Tests que mutan la BD real** | `tests/integration/sqlite-persistence.test.ts` importa `db`; `tests/security/user-enrollment-crypto.test.ts:90-168` formaliza usuarios y resetea la contraseña de `USR-001` | Usar `DB_PATH` temporal o SQLite en memoria; nunca ejecutar tests contra `backend/data/sgdo_soberano.db`. Añadir transacciones/rollback por test. |
| A5 | **TypeScript no es estricto** | `tsconfig.json` sin `strict`, `noImplicitAny`, `noUncheckedIndexedAccess`; el quality gate solo ejecuta `tsc --noEmit` | Activar `strict: true` y corregir errores progresivamente. Añadir ESLint + Prettier. |
| A6 | **Accesibilidad incompleta pese a declarar WCAG 2.2 AA** | `LoginModule.tsx:187-211` y múltiples formularios usan `<label>` sin `htmlFor`/`id`; modales sin focus trap/Escape/restauración de foco; charts Recharts sin alternativa textual; controles de 28px (`App.tsx:974-1000`) | Asociar labels, gestionar foco en modales, añadir `aria-label` a iconos, tablas/alternativas para gráficos, objetivos táctiles ≥44px, auditoría con axe. |
| A7 | **Dependencia vulnerable** | `npm audit`: `dompurify 3.4.17` vía `jspdf@4.2.1` (high) | `npm audit fix` o actualizar `jspdf`/`dompurify`. Añadir `npm audit` al CI. |
| A8 | **CORS permisivo y cabeceras incompletas** | `backend/app.ts:12-31`: refleja cualquier `Origin`, sin allowlist; `X-XSS-Protection` obsoleto; sin CSP/HSTS; `express.json({ limit: '10mb' })` | Allowlist de orígenes, Helmet/CSP, HSTS, `X-Frame-Options: DENY`, límites de body por endpoint. |
| A9 | **CRUD de usuarios no persistente y 2FA ficticio** | `UserManagementPanel.tsx:204-290` solo hace `setUsers(...)`; no hay POST/PUT al backend. `dobleFactorAuth` es solo un booleano de UI | Implementar endpoints CRUD persistentes y auditoría. Implementar 2FA real o eliminar la afirmación. |
| A10 | **Desajustes de campos entre frontend y backend** | `ExecutiveSinglePaneDashboard.tsx:117-123` envía `firmante/comentarios`; `dashboardsService.ts:281` espera `ministroNombre/observaciones`. `CiberdefensaDashboard.tsx:121-128` envía `aprobadoPor`; el servicio espera `aprobadorNombre` | Unificar contratos con un esquema compartido (Zod/TypeScript) y tests de contrato. |
| A11 | **Alertas en memoria, no en SQLite** | `backend/services/alertsService.ts:7` usa un array; existe tabla `impact_incidents` en `database.ts:84` pero no se usa | Persistir incidentes y ACK/resolución; recuperar al reiniciar. |
| A12 | **Captura sin transacción** | `sqliteStore.ts:436-452`: inserta captura y luego indicadores; si falla un indicador, queda una captura parcial | Envolver captura + indicadores + corte en una transacción. |
| A13 | **Token sin revocación y en localStorage** | `tokenService.ts:62` emite 24h; `auth.routes.ts:271` logout no invalida; `LoginModule.tsx:72` guarda en `localStorage` | Vida corta + refresh token, `jti` y lista de revocación, o cookies `HttpOnly/Secure/SameSite`. |

---

## 5. Hallazgos medios y deuda técnica (P2)

1. **Node y SQLite:** `README.md` dice Node 18+, pero `backend/db/database.ts` usa `node:sqlite` (`DatabaseSync`), API experimental y no disponible en Node 18/20. Añadir `"engines": { "node": ">=22.5" }` o migrar a `better-sqlite3` si se necesita compatibilidad.
2. **Documentación desincronizada:**
   - `docs/03_ESQUEMA_BASE_DATOS_Y_MODELO.md` describe `usuarios`, `entes` y `auditoria_logs`, pero el esquema real usa `usuarios_institucionales`, no tiene `entes` ni `auditoria_logs`, y añade `impact_incidents`/`system_state`.
   - `docs/ARQUITECTURA_TRD.md` menciona `backend/controllers/` y `backend/server.ts`, que no existen; el arranque real es `server.ts` + `backend/app.ts`.
   - `docs/TAREAS_IMPLEMENTACION.md` declara “100% completado” pese a los gaps anteriores.
   - `README.md` raíz menciona “PBKDF2/scrypt”; el código solo usa `scrypt`.
3. **Solo existe un ADR** para decisiones críticas. Faltan ADRs para: esquema de autenticación/token, uso de `node:sqlite`, estrategia offline, cache PWA, tratamiento de PII/seeds, Merkle vs RFC 6962, dependencias externas y aislamiento de tests.
4. **Persistencia del estado central como un único JSON:** `system_state` guarda todo el `CentralStore` en una fila. Se pierde el modelo relacional, hay write amplification y no escala a más de un proceso. Valorar tablas normalizadas o al menos separar dominios.
5. **Rutas duplicadas:** `backend/app.ts` monta `/api` y `/api/v1`, y a su vez las rutas incluyen alias `/v1/...`, generando rutas como `/api/v1/v1/auth/login`. Simplificar el montaje.
6. **Sin migraciones:** solo `CREATE TABLE IF NOT EXISTS`; los cambios de esquema no se aplican a bases existentes.
7. **Ruta de BD dependiente de `process.cwd()`:** `database.ts` usa `process.cwd()`, por lo que arrancar desde otro directorio crea/usa otra BD. Usar ruta basada en `import.meta.url` o `DB_PATH`.
8. **Sin cierre ordenado de SQLite:** no hay `SIGINT`/`SIGTERM` que cierre la conexión WAL.
9. **SEO:** al ser una aplicación interna, debería llevar `robots.txt` con `Disallow` y `meta robots noindex, nofollow`; si algún día es pública, faltan `canonical`, `og:image` y sitemap.
10. **UX/arquitectura frontend:** no hay router ni deep links; recargar pierde el módulo. `alert()` bloqueante en dashboards, sin Error Boundary, y `syncCentralDashboards` se dispara en cada cambio de `report` sin debounce (`App.tsx:170-195`).
11. **Repositorio:** hay binarios pesados y duplicados (shapefiles de ~9,5 MB, DOCX/PDF, logos repetidos, `untitled.tsx` vacío, `Nueva carpeta/`). Valorar Git LFS o un repositorio de datos separado.
12. **Metadatos del paquete:** `name: "react-example"`, `version: "0.0.0"`, sin `engines`, sin licencia, script `clean` con `rm -rf` (no funciona en Windows nativo).

---

## 6. Contraste documentación/ADR vs. código

| Afirmación documental | Realidad en código |
|---|---|
| “RBAC estricto por endpoint” (`SEGURIDAD_ACCESOS.md`, `TAREAS`) | Solo `/auth/session` usa `authenticateToken`; el resto está abierto. |
| “Árboles de Merkle RFC 6962” | La gestión de hojas impares duplica el último nodo, no promueve como RFC 6962. |
| “0 dependencias en nube / Air-Gapped” | Google Fonts, unpkg, CARTO/OSM/Esri y `share.google`. |
| “2FA activo” | `dobleFactorAuth` es solo un flag de UI; no hay segundo factor. |
| “Sellos inmutables sin UPDATE/DELETE” | No hay triggers ni permisos que lo impidan; además el refrendo no está autenticado. |
| “43 pruebas / Quality Gate 100%” | Los tests mutan la BD real y no cubren rutas/middleware; `tsc` no es estricto. |
| “Node.js 18+” | `node:sqlite` requiere Node 22.5+ y es experimental. |
| “Esquema de BD documentado” | `docs/03` no coincide con `database.ts`. |
| ADR-0001 “SQLite nativo/better-sqlite3” | Se eligió `node:sqlite` sin ADR que lo justifique ni análisis de estabilidad. |

---

## 7. Plan de mejora propuesto

### Fase 0 — Contención de seguridad (2-4 días)

1. Eliminar el auto-login (`currentUser = null`) y restaurar sesión solo con token válido.
2. Eliminar el login offline por identificador y el fallback de formalización.
3. Proteger todos los endpoints operativos y `/admin/*` con `authenticateToken` + roles.
4. Crear DTOs que no expongan `password_hash`, `password_salt` ni `recovery_code`.
5. Quitar credenciales por defecto, seeds con PII y `usuarios.md` del repositorio.
6. No devolver el OTP al cliente; rate limiting y bloqueo por intentos.
7. Endurecer CORS/CSP/Helmet y limitar el tamaño de payload.
8. Aislar los tests en una BD temporal.

### Fase 1 — Autenticación, auditoría e integridad (1-2 semanas)

- Revocación de tokens, `jti`, rotación y cookies `HttpOnly` o sesión corta + refresh.
- Bloqueo real de `bound_device_id`.
- Auditoría persistente de login, cambios de rol, reset y refrendo.
- Refrendo autenticado, 8 KPIs + Merkle + hash del sello anterior + tabla append-only.
- Merkle RFC 6962 con vectores oficiales.
- Tests de integración de rutas, RBAC, recuperación y Merkle.

### Fase 2 — Soberanía, rendimiento y accesibilidad (1-2 semanas)

- Autoalojar fuentes/CSS y mapas; eliminar toda llamada externa.
- Lazy loading de dashboards y GeoJSON; TopoJSON; optimizar logo (1,1 MB) a WebP/AVIF; `manualChunks`.
- Presupuesto de rendimiento en CI (LCP < 2,5 s, INP < 200 ms, CLS < 0,1, JS inicial < 300 KB gzip).
- Labels asociados, focus trap en modales, `aria-current`, alternativas a gráficos, targets ≥44px.
- Añadir `axe-core` + Playwright/Lighthouse al CI.

### Fase 3 — Persistencia, calidad y documentación (1 semana)

- Transacciones en captura; migraciones versionadas; persistir alertas.
- CRUD real de usuarios y 2FA real (o retirar la afirmación).
- Corregir contratos frontend/backend (`firmante`, `aprobadoPor`).
- Activar `strict` en TypeScript, ESLint y Prettier.
- Actualizar ADRs (autenticación, offline, PWA, Merkle, PII, tests) y sincronizar `docs/03`, TRD, README y TAREAS.
- Limpiar repo (binarios, duplicados, `untitled.tsx`).

---

## 8. Quick wins recomendados para las próximas 48 horas

1. `App.tsx:103` → `useState<UserAccount | null>(null)` y restaurar sesión desde token.
2. Eliminar el bloque de fallback de `LoginModule.tsx:94-133`.
3. Aplicar `authenticateToken` a todas las rutas salvo auth/health.
4. Añadir un serializer `toPublicUser()` y dejar de devolver `SELECT *`.
5. Quitar `recoveryCode` de la respuesta HTTP y el auto-relleno del modal.
6. Bloquear `bound_device_id` distinto con 403.
7. `npm audit fix` para `dompurify`/`jspdf`.
8. Añadir `strict: true` y corregir los primeros errores.

---

## 9. Conclusión

El proyecto tiene buenos cimientos técnicos y una documentación ambiciosa, pero hoy existen **tres bypass de autenticación**, **RBAC inexistente en el servidor**, **fuga de hashes/sales/OTP** y **contradicciones directas con las promesas de soberanía e inmutabilidad**. La prioridad absoluta es la Fase 0; sin ella, cualquier otra mejora (rendimiento, accesibilidad, SEO) queda en segundo plano porque el sistema no es seguro para operar.

---

## Anexo A — Evidencia de ejecución

```
$ npx tsc --noEmit
(sin salida, exit code 0)

$ npm audit --omit=dev
dompurify  <=3.4.18
Severity: high
DOMPurify: SAFE_FOR_TEMPLATES bypass...
1 high severity vulnerability
```

```
dist/assets/index-D53GQRxo.js
  raw    5.551,5 KB
  gzip   1.712,4 KB
  brotli 1.230,8 KB
```

---

## Anexo B — Archivos clave revisados

- `src/App.tsx`
- `src/components/LoginModule.tsx`
- `src/components/PasswordRecoveryModal.tsx`
- `src/components/FormalizationModal.tsx`
- `src/components/UserManagementPanel.tsx`
- `src/components/dashboards/ExecutiveSinglePaneDashboard.tsx`
- `src/components/dashboards/CiberdefensaDashboard.tsx`
- `src/components/VenezuelaLeafletMap.tsx`
- `backend/app.ts`
- `backend/db/database.ts`
- `backend/db/sqliteStore.ts`
- `backend/middleware/authMiddleware.ts`
- `backend/routes/auth.routes.ts`
- `backend/routes/captura.routes.ts`
- `backend/routes/dashboards.routes.ts`
- `backend/services/tokenService.ts`
- `backend/services/passwordService.ts`
- `backend/services/merkleService.ts`
- `backend/services/dashboardsService.ts`
- `backend/services/alertsService.ts`
- `public/sw.js`
- `index.html`
- `tsconfig.json`
- `package.json`
- `docs/**/*.md`
- `tests/**/*.test.ts`

---

## Anexo C — Seguimiento de Fase 0 (2026-12-08)

### Controles implementados

- [x] Auto-login eliminado (`currentUser` inicia en `null`).
- [x] Sesión restaurada solo mediante `/api/v1/auth/session`.
- [x] Fallback de login offline eliminado.
- [x] Fallback de formalización offline eliminado.
- [x] Rutas operativas y administrativas protegidas con token.
- [x] Administración de usuarios restringida a `SUPER_ADMIN`.
- [x] Respuestas de usuario sin `password_hash`, `password_salt`, `recovery_code` ni `recovery_token_exp`.
- [x] Token temporal `formalization` de 15 minutos separado de la sesión operativa.
- [x] Bloqueo por dispositivo retirado por ADR-0016 (el dispositivo queda informativo; el login valida contraseña, estado y sesión).
- [x] Bloqueo tras cinco intentos fallidos.
- [x] Recuperación automática deshabilitada sin canal OTP seguro.
- [x] Service Worker sin caché de `/api/*`.
- [x] Pruebas aisladas con base SQLite temporal y secreto de test.
- [x] `npm audit --omit=dev` sin vulnerabilidades altas/críticas.
- [x] Pruebas de autorización HTTP añadidas (`tests/security/api-authorization.test.ts`).

### Pendientes que no bloquean la contención, pero sí el despliegue

- Revocación server-side de sesiones y cookies `HttpOnly`.
- 2FA real.
- RBAC por módulo en alertas e inteligencia.
- Canal institucional de recuperación de contraseña.
- Refrendo encadenado y Merkle RFC 6962 con vectores oficiales.
- `strict` de TypeScript y tipos React.
- Eliminación de dependencias externas para modo air-gapped.
- Accesibilidad de formularios, modales y gráficos.
- Optimización del bundle y GeoJSON.

### Evidencia de cierre

```text
npm test        → 52 pruebas, 12 suites, 0 fallos
npm run quality-gate → Fase 0 aprobada
npm audit --omit=dev → 0 vulnerabilidades
```

---

## Anexo D — Seguimiento de Fase 1 (2026-12-08)

### Implementado

- Migración versionada `001_phase1_sessions_audit_seals`.
- Sesiones persistidas en `sessions` con `jti`, expiración y revocación.
- Middleware valida la sesión en SQLite, no solo la firma del token.
- Logout revoca la sesión; cambio de contraseña y re-enrolamiento revocan todas las sesiones del usuario.
- `audit_events` append-only con hash chain, redacción de datos sensibles y triggers de inmutabilidad.
- Refrendo encadenado con 8 KPIs, capturas, Merkle RFC 6962, `previous_seal_hash` y transacción atómica.
- Sellos y eventos protegidos contra `UPDATE`/`DELETE`.
- Nuevo `POST /api/v1/cortes/cerrar` y control en el modal de refrendo.
- Pruebas de revocación de sesiones, auditoría, cadena de sellos y Merkle impar.

### Pendientes

- Cookie `HttpOnly` + CSRF.
- Fuente oficial de los 8 KPIs desde capturas, no desde `system_state`.
- PKI para firma no repudiable.
- UI de auditoría persistente y consola de sesiones.
- Limpieza programada de sesiones expiradas.
- Migración de toda la aplicación a `strict` y tipos React.

---

## Anexo E — Mitigaciones Fase 2 (2026-12-08)

### Implementado

- Cookie de sesión `HttpOnly` y CSRF de doble envío (`sgdo_session` + `sgdo_csrf` + `X-CSRF-Token`).
- Eliminación de `sgdo_auth_token` en `localStorage`; `authFetch` usa cookies y CSRF.
- `KpiService` calcula los 8 KPIs desde `valores_indicador` del corte.
- Cierre de corte con snapshot de KPIs, versión de fórmula y conteo de capturas.
- Triggers que impiden capturas sobre cortes cerrados/refrendados.
- `SealService.verifyChain` recalcula Merkle, payload y hash de sello.
- Refrendo exclusivo del rol `MINISTRO`.
- Auditoría persistida en UI con verificación de cadena y exportación CSV segura.
- Consola de sesiones activas con revocación.
- Limpieza de sesiones al inicio y cada 6 horas.

### Pendientes reales

- Fórmula metodológica oficial de KPIs y su versión aprobada.
- PKI para firma no repudiable.
- Anclaje externo/WORM de auditoría.
- Pruebas E2E de navegador.
- Migración a `strict` y tipos React.
