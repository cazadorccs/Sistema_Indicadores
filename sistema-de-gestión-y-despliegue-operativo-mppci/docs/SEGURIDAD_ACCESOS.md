# Matriz de Seguridad, Privilegios RBAC y RACI
## Sistema de Gestión y Despliegue Operativo (SGDO-VSCC)
**Documento:** `SEGURIDAD_ACCESOS.md`  
**Conformidad:** Principio II (Cero Confianza) y Principio IV (Separación de Roles)  

---

## 1. Niveles de Seguridad y Roles RACI

```mermaid
flowchart TD
    subgraph ESTRATEGICO["Nivel 1: Estratégico (C-Level)"]
        MIN["MINISTRO (Rol A/I)"]
        VIC["VICEMINISTRO (Rol A)"]
    end
    
    subgraph TACTICO["Nivel 2: Táctico & Auditoría"]
        AUD["AUDITOR_CONTRALOR (Rol C/I)"]
        ADM["SUPER_ADMIN (Gobernanza)"]
    end
    
    subgraph OPERATIVO["Nivel 3: Operativo (Entes Adscritos)"]
        O1["REDTV / CONATEL (Eje 2)"]
        O2["VTV / RNV / TELESUR (Eje 1)"]
        O3["DGMIR / MIPPCI Territorial (Ejes 3 y 4)"]
    end

    ESTRATEGICO --> TACTICO
    TACTICO --> OPERATIVO
```

---

## 2. Matriz de Autorización por Módulo (RBAC Matrix)

| Módulo del Sistema | `SUPER_ADMIN` | `MINISTRO` | `VICEMINISTRO` | `AUDITOR` | `SALA_OPERATIVA_ENTE` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Tablero C-Level Ejecutivo** | ❌ Bloqueado | ✅ Total + Firma | ❌ Bloqueado | ❌ Bloqueado | ❌ Bloqueado |
| **Tableros Especializados (NOC, Ciberdefensa, Digital, Operatividad)** | ❌ Bloqueado | ✅ Total | ❌ Bloqueado | ❌ Bloqueado | ❌ Bloqueado |
| **Planilla Captura por Ente (SCIC)** | ✅ Total | ❌ Bloqueado | 👁️ Consulta | 👁️ Solo Lectura | ✅ Solo su Ente |
| **Captura Eje 1 (Medios)** | ✅ Total | 👁️ Consulta | 👁️ Consulta | 👁️ Solo Lectura | ✅ Si es Ente Medios |
| **Captura Eje 2 (Plataformas)** | ✅ Total | 👁️ Consulta | 👁️ Consulta | 👁️ Solo Lectura | ✅ Solo REDTV/CONATEL |
| **Captura Eje 3 (Gestión Comunicacional)** | ✅ Total | 👁️ Consulta | 👁️ Consulta | 👁️ Solo Lectura | ✅ Solo Entes Autorizados |
| **Captura Eje 4 (MIPPCI Territorial)** | ✅ Total | 👁️ Consulta | 👁️ Consulta | 👁️ Solo Lectura | ✅ Central / CONATEL |
| **Gestión de Usuarios & Roles** | ✅ Total | ❌ Bloqueado | ❌ Bloqueado | 👁️ Solo Lectura | ❌ Bloqueado |
| **Poner a Cero (Reset) / Carga Masiva** | ✅ Total | ❌ Bloqueado | ❌ Bloqueado | ❌ Bloqueado | ❌ Bloqueado |
| **Auditoría RACI & Sellos SHA-256** | ✅ Total | ✅ Consulta | ✅ Consulta | ✅ Fiscalización | 👁️ Solo su historial |

> **Flujo operativo en tres etapas.** Los perfiles con permiso `DASHBOARD` ven las etapas 2 (Tablero Principal y Mapa) y 3 (Cumplimiento por Frecuencia SCIC). La etapa 1 (Formularios Oficiales) solo aparece si el usuario tiene autorización de captura vigente para su ente. El **Tablero de control especializado** queda reservado a la **Máxima Autoridad** (`MINISTRO` / `raciRole = MAXIMA_AUTORIDAD`): no se muestra a los demás perfiles y la navegación directa a esos módulos queda bloqueada por la guarda RBAC del cliente. El `SUPER_ADMIN` no hereda este acceso; solo puede revisarlo mediante la simulación explícita de un usuario `MINISTRO`.

---

## 3. Políticas de Protección y Cero Confianza

1. **Aislamiento en Red:** El sistema opera en intranet institucional sin acceso directo de salida a internet público.
2. **Defensa en Profundidad:** Las restricciones de acceso se aplican en dos capas independientes:
   - **Capa Cliente (Frontend):** Menús y rutas se ocultan dinámicamente y se bloquea la navegación con pantalla de `Acceso Denegado`.
   - **Capa Servidor (Backend Middleware):** Los endpoints `/api/...` rechazan con código `HTTP 403 Forbidden` cualquier petición cuyo token o cédula no posea los permisos explícitos requeridos.
3. **Inmutabilidad de Sellos:** Los registros con firma SHA-256 no admiten operaciones `UPDATE` o `DELETE` bajo ninguna circunstancia.

---

## 4. Estado de Implementación — Fase 0 (Contención de Seguridad)

La Fase 0 implementó los siguientes controles:

- **Sin auto-login:** la aplicación inicia en la pantalla de acceso y restaura la sesión solo mediante `/api/v1/auth/session`.
- **Sin autenticación offline:** un error de red no permite iniciar sesión con cédula, correo o nombre.
- **Rutas protegidas:** `/api` y `/api/v1` exigen `Bearer` token para capturas, dashboards, alertas, inteligencia y administración.
- **RBAC administrativo:** el listado de usuarios, el cambio de contraseña y el re-enrolamiento exigen `SUPER_ADMIN`.
- **Proyección pública de usuario:** las respuestas excluyen `password_hash`, `password_salt`, `recovery_code` y `recovery_token_exp`.
- **Token de formalización:** los usuarios `PRECARGADO` reciben un token de 15 minutos con `scope=formalization`, inutilizable para operar el sistema.
- **Vinculación de dispositivo:** el `bound_device_id` se conserva como dato informativo del enrolamiento, pero **no bloquea el login**; un usuario `ENROLADO` puede ingresar con su contraseña desde cualquier equipo (ADR-0016).
- **Bloqueo por intentos fallidos:** cinco intentos fallidos bloquean la cuenta.
- **Recuperación deshabilitada:** no se devuelve ningún OTP al navegador hasta que exista entrega fuera de banda.
- **Caché PWA sin datos operativos:** el Service Worker no cachea respuestas `/api/*` y purga cachés anteriores.
- **Pruebas aisladas:** `npm test` usa una base SQLite temporal y un secreto de sesión exclusivo.

### Pendientes para fases posteriores

- Revocación server-side de sesiones y cookies `HttpOnly`.
- 2FA real.
- RBAC por módulo en todas las rutas de alertas e inteligencia.
- Recuperación de contraseña con canal institucional verificado.
- Refrendo encadenado (hash anterior + 8 KPIs) y Merkle RFC 6962 con vectores oficiales.
- Migración a `strict` de TypeScript y resolución de la deuda de tipos del frontend.
- Eliminación de dependencias externas (Google Fonts, teselas de mapas, unpkg) para cumplimiento air-gapped.

---

## 5. Estado de Implementación — Fase 1

- **Sesiones revocables:** cada login crea una sesión persistida con `jti`; el middleware consulta SQLite y rechaza sesiones revocadas o expiradas.
- **Logout real:** `/auth/logout` revoca la sesión activa.
- **Revocación administrativa:** cambio de contraseña o re-enrolamiento revoca todas las sesiones del usuario.
- **Auditoría append-only:** tabla `audit_events` con cadena de hashes y triggers que impiden `UPDATE`/`DELETE`.
- **Refrendo encadenado:** cada sello enlaza el hash del anterior, incluye 8 macroindicadores, capturas y raíz Merkle RFC 6962.
- **Cortes formales:** el refrendo exige un corte `CERRADO`; se añadió `POST /api/v1/cortes/cerrar`.
- **Sellos inmutables:** triggers `prevent_sellos_update` y `prevent_sellos_delete`.
- **Consulta de auditoría:** `GET /api/v1/audit/events` y `GET /api/v1/audit/verify`, restringidas a auditoría, ministro o superadministrador.

### Pendientes tras Fase 1

- Migrar el token de `localStorage` a cookie `HttpOnly` con CSRF.
- Revocación de sesiones desde una consola administrativa de UI.
- Firma digital no repudiable con PKI/certificado institucional.
- Definir la fuente oficial de los 8 KPIs directamente desde capturas persistidas, no desde `system_state`.
- Migrar la UI de auditoría local a la bitácora persistente.
- Rotación de secretos y limpieza programada de sesiones expiradas.

---

## 6. Estado de Implementación — Mitigaciones Fase 2

- **Sesión por cookie:** la sesión se transporta en `sgdo_session` con `HttpOnly`, `SameSite=Strict` y `Secure` controlado por `COOKIE_SECURE` (automático según HTTPS en producción si se omite; `false` en el despliegue HTTP de `sgdo.mippci.gob.ve`, [ADR-0014](adr/ADR-0014-operacion-http-sin-tls.md)). Los clientes Bearer se mantienen para pruebas y automatización.
- **CSRF de doble envío:** cookie `sgdo_csrf` no HttpOnly y encabezado `X-CSRF-Token` obligatorio para mutaciones autenticadas por cookie.
- **Frontend sin token en localStorage:** `authFetch` ya no lee `sgdo_auth_token`; adjunta CSRF y usa credenciales same-origin.
- **KPIs desde capturas:** `KpiService` deriva los 8 macroindicadores desde `valores_indicador` del corte. Si falta uno, el cierre y el refrendo fallan.
- **Snapshot de corte:** el cierre guarda `kpi_snapshot_json`, `kpi_formula_version` y `capture_count`.
- **Capturas bloqueadas tras cierre:** triggers impiden INSERT/UPDATE/DELETE en capturas de cortes cerrados o refrendados.
- **Sellos verificables:** `SealService.verifyChain` recalcula payload, Merkle y hash del sello; el payload canónico se persiste en `payload_json`.
- **Refrendo exacto:** solo el rol `MINISTRO` puede refrendar; `SUPER_ADMIN` no hereda la autoridad de firma.
- **Auditoría visible:** la UI consulta `audit_events`, muestra el estado de la cadena y permite exportar CSV escapado.
- **Consola de sesiones:** administración puede listar y revocar sesiones activas.
- **Limpieza de sesiones:** limpieza al inicio y cada 6 horas, con retención de 30 días.

### Límites explícitos

- Sin PKI/certificado institucional no existe firma digital no repudiable; los sellos son de integridad y atribución de sesión.
- La cadena de auditoría detecta alteraciones desde la aplicación, pero no protege frente a un administrador con acceso directo al archivo SQLite.
- La fórmula V1 de KPIs usa promedio simple de valores reportados; debe sustituirse por la fórmula metodológica oficial aprobada.

## 7. Formalización de Cuentas Precargadas por Invitación

- Las cuentas `PRECARGADO` (precargas existentes y altas directas de `SUPER_ADMIN`) quedan con `estado = ACTIVO`, sin contraseña salvo que el administrador asigne una provisional, sin fotografía y con cédula provisional `PENDIENTE-*` cuando aplica.
- El funcionario selecciona ente y nombre en el login, e ingresa un **código de invitación de un solo uso**.
- El código se almacena como HMAC-SHA256 con `SERVER_SECRET`; nunca en texto plano. Vence a los 30 días y se marca como usado al formalizar.
- `GET /api/v1/auth/preload/entes` solo devuelve `id`, nombre, apellido y cargo. No expone correo, cédula ni teléfono.
- `POST /api/v1/auth/preload/verify` exige cuenta `PRECARGADO`, invitación vigente y no usada. Emite una sesión temporal `formalization` de 15 minutos en cookie `HttpOnly` y `SameSite=Strict`.
- La formalización exige cédula y teléfono cuando la ficha está incompleta, valida el formato `V-12345678`/`E-12345678`, rechaza cédulas duplicadas y ya no exige un dispositivo para poder iniciar sesión después.
- Límites de intentos: 30/min para el listado y 10/min para la verificación.
- El archivo `backend/data/invitaciones_formalizacion.csv` contiene los códigos en claro y está ignorado por Git; debe entregarse por un canal seguro y no versionarse.
- Esta invitación **no sustituye** la verificación de identidad institucional ni una PKI. Si se pierde el archivo, deben regenerarse las invitaciones.

## 8. Registro Público de Cuentas No Precargadas

- El login ofrece **“Mi cuenta no está precargada: solicitar registro”**.
- El formulario público pide ente, nombre, apellido, cédula, correo, teléfono, cargo y **contraseña (mínimo 10 caracteres)**. No crea acceso hasta la aprobación.
- La solicitud queda en `solicitudes_registro` con estado `PENDIENTE`; la contraseña se almacena como hash/sal scrypt y nunca se devuelve en el listado administrativo.
- El administrador la revisa en **Gestión de Usuarios → Solicitudes de Registro** y puede aprobar o rechazar.
- **Alta directa de funcionario:** el formulario “Nuevo Usuario” llama a `POST /api/v1/admin/users`, valida ente/rol/permisos, crea la cuenta `PRECARGADO`, emite una invitación de un solo uso y admite una contraseña provisional opcional (scrypt) que el funcionario debe cambiar al formalizar.
- **Edición de funcionario:** `PUT /api/v1/admin/users/:userId` persiste datos, ente, rol de sistema, rol RACI, estado, nivel de acceso y permisos; revoca sesiones del usuario si cambian atributos de seguridad y audita `USER_UPDATED_BY_ADMIN`. No permite que un administrador modifique sus propios privilegios ni dejar el sistema sin `SUPER_ADMIN` activo.
- **Solicitudes de Registro:** aprobar crea una cuenta `ACTIVO` + `ENROLADO` con la contraseña definida en la solicitud, derivada del eje del ente, **sin código de invitación**. Solo las cuentas `PRECARGADO` (precargas existentes y altas de `SUPER_ADMIN`) usan código de formalización.
- El código de invitación se muestra **una sola vez** al administrador y se anexa a `backend/data/invitaciones_formalizacion.csv` (ignorado por Git).
- Límites: 30/min para el catálogo de entes y 5/min para el envío de solicitudes.
- Los endpoints administrativos exigen `SUPER_ADMIN` y CSRF.
- Una solicitud aprobada o un alta directa no equivalen a identidad verificada: deben basarse en la nómina y en canales institucionales. Las cuentas públicas aprobadas inician sesión directamente con su contraseña; las `PRECARGADO` completan la formalización con foto y contraseña.

## 9. Estructura RACI Multi-Usuario por Ente y Carga Definitiva

Además del `rol_sistema`, cada usuario recibe asignaciones RACI por ente en
`usuario_asignaciones_ente`. Un mismo ente puede tener varias personas con
responsabilidades distintas y un usuario puede tener roles diferentes en entes
diferentes.

| Rol de ente | RACI | Captura | Envía | Revisa/Aprueba | Consulta | Fiscaliza |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| `OPERADOR_ENTE` | R | ✅ | ✅ | ❌ | ✅ | ❌ |
| `COORDINADOR_INDICADORES_ENTE` | C/A | ❌ | ❌ | ✅ | ✅ | ✅ |
| `AUTORIDAD_ENTE` | I | ❌ | ❌ | ❌ | ✅ | ❌ |
| `AUDITOR_ENTE` | C/I | ❌ | ❌ | ❌ | ✅ | ✅ |

- La asignación y revocación por ente solo la realiza `SUPER_ADMIN` mediante
  `/api/v1/admin/ente-assignments*` (CSRF obligatorio en mutaciones) y queda en
  `audit_events` (`ENTE_ROLE_ASSIGNED`, `ENTE_ROLE_REVOKED`).
- **Separación de funciones:** el usuario que registró o envió una captura no
  puede revisarla ni aprobarla aunque también sea coordinador del ente. La
  decisión se valida en servidor con HTTP `403`.
- **Estados de captura:** `BORRADOR` → `EN_REVISION` → `OBSERVADO` /
  `CORREGIDO` → `EN_REVISION` → `APROBADO`. Solo `APROBADO` constituye la carga
  definitiva de indicadores del ente.
- **Inmutabilidad:** triggers SQLite impiden `UPDATE`/`DELETE` de capturas
  `APROBADO`, edición de `payload_json`/`audit_hash`/indicadores en
  `EN_REVISION` y modificaciones al historial `captura_historial_estados`.
- El historial de estados y cada transición se registran en `audit_events`
  (`CAPTURA_ENVIADA_REVISION`, `CAPTURA_OBSERVADA`, `CAPTURA_APROBADA`).
- `POST /api/v1/cortes/cerrar` exige que todas las capturas del corte estén
  `APROBADO`; de lo contrario responde `409`.
- Los roles históricos se traducen en la migración `006`: `SALA_OPERATIVA_ENTE`
  → `OPERADOR_ENTE`, `DIRECTOR_GENERAL` → `COORDINADOR_INDICADORES_ENTE` y
  `ANALISTA_ESTADISTICA` → `AUDITOR_ENTE`. Una vez registradas asignaciones,
  una revocación explícita no se revierte automáticamente.
- Límite explícito: la aprobación es atribución de sesión, no firma digital
  PKI; ver `docs/adr/ADR-0012-estructura-raci-multi-usuario-por-ente.md`.

## 10. Periodicidad Diaria, Semanal y Consolidado Mensual

- **Calendario institucional:** zona `America/Caracas` (UTC-4), validado en
  servidor (`backend/services/periodCalendarService.ts`).
  - `DIARIA`: solo la fecha en curso hasta las 23:59.
  - `SEMANAL`: únicamente los viernes hasta las 23:59.
  - `MENSUAL_DIRECTA`: únicamente el último viernes del mes hasta las 23:59.
- Las ventanas se verifican antes de capturar; fechas futuras o fuera de
  ventana responden `403` (`FUERA_DE_VENTANA`, `FECHA_FUTURA`). La UI no es la
  única barrera.
- **Capturas periódicas:** `registros_captura_periodica` y
  `valores_indicador_periodica` replican el flujo RACI y los triggers de
  inmutabilidad de las capturas semanales. La separación de funciones
  (capturador ≠ revisor) se mantiene para diarias y mensuales directas.
- **Consolidado mensual:** es de solo lectura. Se construye únicamente con
  capturas `APROBADO` (semanales, diarias y mensual directa) y registra sus
  fuentes y hashes en `consolidado_fuentes`. Los datos faltantes generan
  advertencias sin bloquear la generación.
- **Generación y aprobación:** exigen `COORDINADOR_INDICADORES_ENTE` del ente
  (o `SUPER_ADMIN`/`VICEMINISTRO`) y quedan en `audit_events`
  (`CONSOLIDADO_MENSUAL_GENERADO`, `CONSOLIDADO_MENSUAL_APROBADO`). Una
  instantánea `APROBADO` no puede regenerarse ni modificarse (trigger SQLite).
- **Trazabilidad:** cada indicador del consolidado expone método de agregación
  (`PROMEDIO`, `SUMA`, `ULTIMO_VALOR`, `DIRECTO`, etc.), fórmula oficial y
  muestras con hash de la captura fuente.
- El montaje `/docs` del portal documental exige `authenticateToken` + rol exacto `SUPER_ADMIN`; cualquier otro usuario recibe `403` y un anónimo `401`.
- Límite explícito: no existe firma PKI del consolidado; la inmutabilidad es de
  aplicación y triggers SQLite. Ver
  `docs/adr/ADR-0013-periodicidad-diaria-semanal-y-consolidado-mensual.md`.
