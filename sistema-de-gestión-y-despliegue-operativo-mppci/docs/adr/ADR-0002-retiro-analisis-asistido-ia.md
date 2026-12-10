# ADR-0002: Retiro del Análisis Asistido por IA y las Contranarrativas Generadas

**Fecha:** 2026-12-08
**Estado:** Aprobado
**Contexto Institucional:** Vicepresidencia Sectorial de Comunicación y Cultura (VSCC) — MIPPCI
**Autores:** Equipo de Arquitectura e Ingeniería de Software

---

## 1. Contexto y Problema
El SGDO-VSCC incorporaba dos funciones de apoyo narrativo:
1. Una síntesis o diagnóstico estratégico ejecutivo generado por heurísticas locales.
2. Un generador de contranarrativas para alertas de la matriz de opinión.

Ambas funciones producían texto interpretativo que podía confundirse con cálculo oficial o con una recomendación refrendada. El sistema debe sostener indicadores deterministas, trazabilidad y responsabilidad humana explícita; por ello se decidió retirar todo análisis asistido por IA de la interfaz y del backend.

## 2. Decisión
Se eliminan del producto:
- Los modales `src/components/AIStrategicBriefModal.tsx` y `src/components/CounterNarrativeModal.tsx`.
- Los botones «IA», «Diagnóstico Estratégico», «Síntesis con IA» y las acciones «Contranarrativa IA» en tableros, listas y mapas.
- `backend/routes/intelligence.routes.ts` y `backend/services/heuristicService.ts`.
- Los endpoints `POST /api/v1/intelligence/strategic-analysis`, `POST /api/v1/intelligence/counter-narrative` y sus alias `/api/v1/gemini/*`.
- La capacidad declarada `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API` y las variables heredadas `GEMINI_API_KEY` / `APP_URL`.

Se conservan:
- El cálculo determinista de los indicadores SCIC y de los 8 KPIs de refrendo.
- Los tableros ejecutivos, la captura semanal, los sellos criptográficos y la auditoría.
- El flujo manual de aprobación de contranarrativas por la máxima autoridad (`/dashboards/ciberdefensa/aprobar-contranarrativa`), que no genera texto automáticamente.
- El despacho de notificaciones, reubicado en `backend/routes/notifications.routes.ts` (`POST /notifications/dispatch`).

## 3. Alternativas Evaluadas
- **Mantener las funciones detrás de una bandera de configuración.** Descartado: conserva superficie de ataque y código sin propietario claro.
- **Sustituir la heurística por un modelo externo.** Descartado: introduce dependencia de red y proveedor no soberano, además de texto no auditable como dato oficial.
- **Retirar solo la interfaz y conservar los endpoints.** Descartado: los contratos seguirían expuestos y sin uso legítimo.

## 4. Contratos y Compatibilidad
- Las rutas retiradas responden `404`; no se mantienen alias `/gemini/*`.
- Las rutas de notificaciones exigen sesión válida y conservan el mismo cuerpo y respuesta funcional.
- No se modifican las fórmulas SCIC, los esquemas de sellos ni las reglas de refrendo.

## 5. Consecuencias
- **Positivas:** menor superficie de ataque, sin dependencia de modelos externos, UI coherente con el principio de decisión humana y datos deterministas.
- **Negativas:** el sistema deja de ofrecer borradores automáticos de narrativa; el equipo debe redactarlos por los canales institucionales.
- **Documentación:** `ARCHITECTURE.md`, `metadata.json`, `.env.example` y las descripciones de roles se actualizan para no prometer funciones retiradas.

## 6. Verificación
- `npx tsc --noEmit`: sin errores.
- `npm test`: 69 pruebas en 16 suites, 100% PASS, incluyendo `404` de rutas retiradas y `200` de notificaciones autenticadas.
- `npm run quality-gate`: aprobado.
- `npm run build`: correcto.
- `npm audit --omit=dev --audit-level=high`: 0 vulnerabilidades.

## 7. Reversión
Si una necesidad institucional futura exige análisis asistido, deberá aprobarse un nuevo ADR con proveedor, política de datos, revisión humana obligatoria y etiquetado explícito del texto como no oficial. La recuperación del código anterior puede hacerse desde el historial de Git, sin restaurar credenciales ni dependencias externas.
