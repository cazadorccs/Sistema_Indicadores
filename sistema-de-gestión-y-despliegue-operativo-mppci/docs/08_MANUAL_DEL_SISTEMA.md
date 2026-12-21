# 08 — Manual del Sistema (SGDO-VSCC)

**Fuentes verificadas:** `package.json`, `server.ts`, `backend/app.ts`, `backend/db/database.ts`, `.env.example`, `scripts/*`, `src/`.

---

## 1. Descripción técnica

Plataforma web monolítica modular:
- **Frontend SPA:** React 19 + TypeScript + Vite 6 + Tailwind CSS 4 + Lucide + Recharts + Leaflet.
- **Backend:** Node.js 22 + Express 4; `tsx` en desarrollo; `esbuild` empaqueta `server.ts` a `dist/server.cjs` para producción.
- **Persistencia:** `node:sqlite` (módulo nativo experimental de Node 22) en archivo local `backend/data/sgdo_soberano.db`, modo WAL, `foreign_keys = ON`, triggers de integridad e inmutabilidad.
- **Pruebas:** `node:test` + `tsx`, ejecutadas con `scripts/run_tests.js` en base temporal aislada y `NODE_ENV=test`.

## 2. Estructura del repositorio

```text
sistema-de-gestión-y-despliegue-operativo-mppci/
├── server.ts, vite.config.ts, index.html, package.json
├── backend/
│   ├── app.ts                 # montaje de rutas, cabeceras y seguridad
│   ├── config/                # entes y entorno
│   ├── db/                    # database.ts (esquema/migraciones) y sqliteStore.ts
│   ├── middleware/            # auth, CSRF, RBAC, rate limit
│   ├── routes/                # auth, captura, consolidados, cortes, auditoría, tableros, alertas, notificaciones, salud
│   ├── services/              # tokens, sesión, contraseña, auditoría, sellos, Merkle, KPI, RACI, calendario, consolidación mensual
│   ├── utils/                 # cookies, DTO de usuario, JSON canónico
│   └── data/                  # base SQLite local y secretos (NO versionar)
├── src/
│   ├── App.tsx, main.tsx
│   ├── components/            # captura por ente, tableros, gestión de usuarios, modales
│   ├── data/                  # catálogo SCIC, entes, datos de demostración
│   ├── types/                 # tipos de tableros/alertas
│   └── utils/                 # permisos, calendario epidemiológico, Excel, offline, consolidación mensual
├── tests/                     # unit/, security/, integration/
├── scripts/                   # run_tests.js, quality_gate.js, bootstrap_admin.ts, scan_documentos.js, start_prod.mjs
├── docs/                      # corpus documental (este directorio)
└── README.md, ARCHITECTURE.md, AGENTS.md
```

## 3. Variables de entorno (sin valores secretos)

| Variable | Rol | Notas |
|---|---|---|
| `PORT` | Puerto HTTP local | Por defecto `3000` |
| `HOST` | Interfaz de escucha | `0.0.0.0` en local; `127.0.0.1` detrás de nginx en producción |
| `CORS_ORIGINS` | Orígenes permitidos separados por coma | Producción: `http://sgdo.mippci.gob.ve,http://192.168.1.210` |
| `TRUST_PROXY` | Confiar en `X-Forwarded-For` | `false` por defecto; `true` detrás de nginx controlado |
| `COOKIE_SECURE` | Atributo `Secure` de cookies | `true`/`false`; si se omite, automático por HTTPS en producción. Despliegue HTTP: `false` ([ADR-0014](adr/ADR-0014-operacion-http-sin-tls.md)) |
| `BOOTSTRAP_ADMIN_PASSWORD` | Contraseña inicial del primer `SUPER_ADMIN` | Mínimo 12 caracteres; no define credencial por defecto |
| `SESSION_SECRET` | Secreto HMAC de sesión | ≥ 32 caracteres; si falta se genera `backend/data/server_key.secret` |
| `DB_PATH` | Ruta alternativa de SQLite | Útil para pruebas/entornos aislados |

Referencia sin secretos: `.env.example` y `deploy/env/production.env.example`. Despliegue objetivo: `192.168.1.210` / `http://sgdo.mippci.gob.ve` (nginx solo HTTP, sin TLS; ver `deploy/README.md` y [ADR-0014](adr/ADR-0014-operacion-http-sin-tls.md)).

## 4. Ciclo de vida de los datos

1. Solicitud pública de registro con contraseña (`solicitudes_registro`), alta/precarga administrativa directa (`POST /api/v1/admin/users`) o precarga existente.
2. Aprobar una solicitud pública crea un usuario `ENROLADO` habilitado con la contraseña scrypt definida en la solicitud, sin código. El alta directa/precarga crea usuario `PRECARGADO` + invitación HMAC de un solo uso; opcionalmente admite contraseña provisional scrypt.
3. Formalización de cuentas `PRECARGADO`: credenciales `scrypt`, foto, cédula/teléfono, cuenta `ENROLADO`; el dispositivo es informativo y no bloquea futuros logins.
4. Login crea sesión persistida (`sessions`) y emite cookie/token.
5. Captura y revisión RACI (semanal/diaria/mensual directa) con historial inmutable.
6. Cierre de corte semanal y consolidado mensual de solo lectura.
7. Refrendo ministerial con sello encadenado + Merkle RFC 6962.
8. Auditoría append-only (`audit_events`) y respaldo externo de la base.

## 5. Comandos de operación y desarrollo

```bash
npm install                 # dependencias
npm run dev                 # servidor de desarrollo en http://localhost:3000
npm run build               # build frontend + bundle servidor
npm run start               # ejecución de producción local
npm test                    # pruebas aisladas con base temporal
npm run quality-gate        # tipos + pruebas + auditoría + corpus documental
npx tsc --noEmit            # verificación de tipos
npm audit --omit=dev --audit-level=high
npm run bootstrap:admin     # restablecer contraseña controlada del primer SUPER_ADMIN
npm run scan:docs           # escaneo documental disponible en scripts
npm run sync?               # NO EXISTE comando de migración separado: las migraciones se aplican al iniciar
```

> No existe un CLI de migración independiente; `initDatabaseSchema()` y `runMigrations()` se ejecutan al importar `backend/db/database.ts`.

## 6. Protocolos de verificación

1. `GET /api/v1/health` → `{ status: "ok", ... }`.
2. `npx tsc --noEmit`, `npm test`, `npm run quality-gate`, `npm run build`, `npm audit --omit=dev --audit-level=high`.
3. Verificar cadena de auditoría: `GET /api/v1/audit/verify` con rol autorizado.
4. Verificar inmutabilidad: intentos de `UPDATE`/`DELETE` sobre capturas aprobadas, sellos o consolidados aprobados deben fallar.
5. Verificar permisos negativos: operador no administra usuarios; coordinador no captura por defecto; autor no aprueba su captura.

## 7. Referencias
- [02_ARQUITECTURA_Y_FLUJO_USUARIO.md](02_ARQUITECTURA_Y_FLUJO_USUARIO.md) · [06_MANUAL_OPERACIONES_Y_CHECKLIST.md](06_MANUAL_OPERACIONES_Y_CHECKLIST.md) · [GUIA_DE_DESARROLLO_Y_BUENAS_PRACTICAS.md](GUIA_DE_DESARROLLO_Y_BUENAS_PRACTICAS.md) · [manuals/MANUAL_INSTALACION.md](manuals/MANUAL_INSTALACION.md)
