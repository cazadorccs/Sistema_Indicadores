# Guía de Desarrollo y Buenas Prácticas — SGDO-VSCC

**Fuentes:** `AGENTS.md`, `docs/OPTIMIZACION_FLUJOS_TRABAJO.md`, `package.json`, `scripts/quality_gate.js`, `docs/SEGURIDAD_ACCESOS.md`.

---

## 1. Antes de programar

1. Leer `AGENTS.md`, `docs/OPTIMIZACION_FLUJOS_TRABAJO.md`, `README.md`, `ARCHITECTURE.md` y el documento/ADR afectado.
2. Cargar explícitamente las Skills relevantes **disponibles**; no afirmar uso de Skills inexistentes. En este entorno son relevantes: `archify`, `best-practices`, `accessibility`, `web-quality-audit`, `performance`, `core-web-vitals`, `seo`, `graphify`, `plantuml`, `anatomy`, `hyperframes`, `media-use`, `opencode`.
3. Trazar código real antes de proponer cambios: rutas, middlewares, servicios, componentes y pruebas.
4. En modo Plan no modificar archivos; entregar plan y esperar cambio de modo/agente.

## 2. Reglas de implementación

- No mezclar refactor cosmético con cambios de seguridad.
- Mantener patrones del proyecto: respuestas `{ success, error/message }`, servicios estáticos, SQLite `withTransaction`, DTO `toPublicUser`.
- No exponer `password_hash`, `password_salt`, `recovery_code`, tokens internos ni PII.
- No cachear APIs autenticadas en Service Worker.
- No credenciales por defecto ni autenticación offline por identificador.
- RBAC y autorización siempre en servidor; la UI solo refleja permisos.
- Recuperación automática deshabilitada hasta contar con canal OTP seguro.
- Sesiones revocables y cookie `HttpOnly` + CSRF en mutaciones por cookie.
- Refrendo solo con rol exacto `MINISTRO`; `SUPER_ADMIN` no hereda firma.
- Solo corte `CERRADO` con 8 KPIs y `previous_seal_hash` puede refrendarse.
- Optimizar por evidencia; no inventar métricas ni controles.

## 3. Flujo de verificación obligatorio

```bash
npx tsc --noEmit
npm test
npm run quality-gate
npm run build
npm audit --omit=dev --audit-level=high
```

- `npm test` debe ejecutarse con `scripts/run_tests.js` (base temporal y secreto aislado).
- `npm run quality-gate` incluye tipos, pruebas, aislamiento, dependencias y corpus documental.
- Una tarea termina cuando compila, las pruebas pasan, el quality gate pasa, el build funciona, la auditoría de dependencias está limpia y la documentación/ADR reflejan el cambio.

## 4. Convenciones de código y datos

- TypeScript estricto incremental; evitar `any` nuevo sin justificación.
- Fechas institucionales en `America/Caracas` para reglas de negocio; pruebas deterministas pueden fijar `SGDO_TEST_NOW` con `NODE_ENV=test`.
- Migraciones aditivas en `backend/db/database.ts` con versión en `schema_migrations`; respetar triggers de inmutabilidad.
- Idempotencia por claves únicas y hash del payload; no introducir duplicados.
- Rutas: declarar autorización por ruta (evitar `requireRoles` a nivel de prefijo `app.use` para no bloquear otros routers).
- Auditoría: registrar eventos críticos con `AuditService.logEvent` sin datos sensibles.

## 5. Documentación y ADRs

- Actualizar `docs/` y ADR cuando cambie diseño, esquema, roles o endpoints.
- Nueva decisión arquitectónica → nuevo ADR en `docs/adr/` usando `template.md`.
- Documentar hallazgos/contradicciones; no ocultarlos.
- No versionar `.env`, `*.db*`, `*.secret`, `usuarios.md`, `invitaciones_formalizacion.csv` ni PII.

## 6. Git

- Commits atómicos y mensaje descriptivo (`feat`, `fix`, `docs`, `test`, `chore`).
- No hacer commit ni push sin solicitud explícita del usuario.
- No incluir artefactos temporales (`dist/`, logs, `.archify/`).

## 7. Referencias
- [INDICE_DOCUMENTACION.md](INDICE_DOCUMENTACION.md) · [05_GUIA_SEGURIDAD_Y_PERMISOS.md](05_GUIA_SEGURIDAD_Y_PERMISOS.md) · [11_BITACORA_AUDITORIA_Y_PROMPTS_SDD.md](11_BITACORA_AUDITORIA_Y_PROMPTS_SDD.md)
