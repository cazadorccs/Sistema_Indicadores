# Reglas de Trabajo para Agentes — SGDO-VSCC

Leer primero `docs/OPTIMIZACION_FLUJOS_TRABAJO.md`.

## Planificación

- Cargar explícitamente las Skills relevantes antes de planificar:
  - Arquitectura/plan de fase: `archify` + `best-practices`.
  - Seguridad/calidad web: `web-quality-audit` + `best-practices`.
  - Frontend: `accessibility` + `performance` + `core-web-vitals` + `seo`.
  - UML: `plantuml` o `archify`.
  - Relaciones de código: `graphify`.
- Leer `README.md`, `ARCHITECTURE.md`, `docs/` y `docs/adr/` antes de proponer cambios.
- En modo Plan no modificar archivos. Si el usuario pide ejecutar, indicar que debe cambiar de agente/modo.
- Todo plan debe incluir: alcance, fuera de alcance, archivos, contratos, migración/rollback, criterios de aceptación, pruebas y riesgos.
- No afirmar que una Skill o modelo se usó sin evidencia real.

## Ollama local

- API: `http://127.0.0.1:11434`.
- Modelos sugeridos: `qwen3.5:4b` (rápido; usar `think:false`), `qwen3-coder:30b` (código), `qwen3.8:27b` (profundo; timeout amplio).
- Usar solo como revisor complementario. Contrastar siempre con código, documentación y pruebas.
- Si la respuesta de un modelo con “thinking” llega vacía, usar `think:false` o aumentar `num_predict`; no tratarla como revisión válida.
- Nunca enviar `.env`, tokens, contraseñas, hashes, OTP, cédulas, teléfonos, emails personales, bases SQLite ni documentos clasificados.
- Si Ollama falla o agota timeout, decirlo; no inventar una revisión.

### Subagente local disponible

- Definición: `.opencode/agents/ollama-reviewer.md`.
- Modelo: `ollama/sgdo-reviewer:16k` (contexto acotado a 16K, salida máxima 1.200 tokens).
- Preparación del modelo: `npm run ollama:setup`.
- Modo: `subagent`, solo lectura (sin edición, shell, web ni subagentes), máximo 5 pasos.
- Invocación sugerida: `Usa el subagente ollama-reviewer para revisar este plan/cambio.`
- Verificación de modelos: `opencode models | Select-String ollama`.
- El subagente no sustituye `npm test`, `npm run quality-gate` ni la revisión humana.

## Implementación

Ejecutar antes de declarar terminado:

```bash
npx tsc --noEmit
npm test
npm run quality-gate
npm run build
npm audit --omit=dev --audit-level=high
```

- `npm test` debe usar `scripts/run_tests.js` (base temporal y secreto aislado).
- No mezclar refactors cosméticos con cambios de seguridad.
- Actualizar `docs/` y el ADR correspondiente.
- No versionar `.env`, bases SQLite, claves ni PII.

## Invariantes de seguridad

- Sin credenciales por defecto.
- Sin autenticación offline por identificador.
- RBAC y autorización en servidor.
- No devolver `password_hash`, `password_salt`, `recovery_code` ni tokens internos.
- No cachear APIs autenticadas en el Service Worker.
- Recuperación automática deshabilitada hasta tener canal OTP seguro.
- Sesiones persistidas y revocables; logout y cambio de credenciales revocan sesiones.
- Sesión en cookie `HttpOnly`; mutaciones por cookie exigen `X-CSRF-Token`.
- KPIs de refrendo derivados de capturas/indicadores; no usar valores por defecto.
- Refrendo solo sobre corte CERRADO, con 8 KPIs y `previous_seal_hash`.
- Solo `MINISTRO` refrenda; `SUPER_ADMIN` no hereda la firma.
- Auditoría append-only con hash chain para operaciones críticas.
- No afirmar firma no repudiable sin PKI/certificado.

## Documentación

- Auditoría: `docs/AUDITORIA_TECNICA_SGDO_VSCC.md`.
- Seguridad/RBAC: `docs/SEGURIDAD_ACCESOS.md`.
- Roadmap: `docs/TAREAS_IMPLEMENTACION.md`.
- Decisiones: `docs/adr/`.
- Flujos de trabajo: `docs/OPTIMIZACION_FLUJOS_TRABAJO.md`.

## Regla final

Una tarea termina cuando compila, las pruebas pasan, el quality gate pasa, el build funciona, la auditoría de dependencias está limpia y la documentación/ADR reflejan el cambio. Una respuesta convincente de un modelo no sustituye esa verificación.
