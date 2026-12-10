# Optimización de Flujos de Trabajo — SGDO-VSCC

**Propósito:** dejar asentadas las reglas operativas para planificar, implementar, auditar y documentar cambios en este proyecto, usando las Skills instaladas y Ollama local como apoyo cuando aporte valor.  
**Ámbito:** agentes de IA y equipo humano que trabajen sobre `sistema-de-gestión-y-despliegue-operativo-mppci/`.  
**Última actualización:** 2026-12-08

---

## 1. Principio general

Antes de planificar o implementar, el agente debe:

1. **Identificar la Skill relevante** y cargarla explícitamente.
2. **Leer la documentación y los ADRs** afectados.
3. **Trazar el código real** antes de proponer cambios.
4. **Separar planificación de ejecución**: en modo Plan no se modifican archivos.
5. **Verificar con comandos** antes de declarar una tarea terminada.
6. **Registrar evidencia** en la documentación o en el ADR correspondiente.

No se debe afirmar que una Skill, un modelo local o una prueba se usó si no hay evidencia real de su ejecución.

---

## 2. Skills instaladas y cuándo usarlas

Ruta base de las Skills: `C:\Users\alexa\.agents\skills`.

| Skill | Uso recomendado en este proyecto |
|---|---|
| **archify** | Planes de arquitectura, flujos, secuencias, estados, ERD, diagramas de despliegue y explicaciones visuales. Usar como referencia principal para planificar fases. |
| **best-practices** | Revisiones de seguridad, CSP, cabeceras, dependencias, XSS, secretos, código moderno y calidad general. |
| **accessibility** | Formularios, modales, foco, teclado, contraste, `aria-*`, WCAG 2.2 AA. |
| **performance** | Bundle, carga, imágenes, fuentes, caching, code splitting. |
| **core-web-vitals** | LCP, INP y CLS; presupuestos de rendimiento. |
| **seo** | Aplicación interna: `noindex`, `robots.txt`; si se publica, metadatos y sitemap. |
| **web-quality-audit** | Auditoría integral de rendimiento, accesibilidad, SEO y buenas prácticas. |
| **graphify** | Consultas sobre relaciones entre archivos, arquitectura y código. |
| **plantuml** | Diagramas UML, secuencia, clases, estados o actividades cuando se prefiera PlantUML. |
| **report** | Reportar incidencias de OpenCode con diagnóstico estándar. |
| **find-skills** | Descubrir o instalar nuevas Skills. |
| **opencode** | Dudas sobre OpenCode, agentes, herramientas, configuración o SDK. |
| **anatomy** | Figuras isométricas y explicaciones visuales de un sistema físico o conceptual. |
| **hyperframes / hyperframes-cli / hyperframes-registry / media-use** | Video, animaciones, música, imágenes, voz y recursos multimedia. |
| **power-apps-code-apps** | Solo si se trabaja con Power Apps Code Apps. |
| **upgrade-react-native** | Solo si se migra React Native. |

### Regla de selección

- **Arquitectura o plan de fase:** `archify` + `best-practices`.
- **Revisión de seguridad:** `best-practices` + `web-quality-audit`.
- **Frontend visual:** `accessibility` + `performance` + `core-web-vitals` + `seo`.
- **Diagrama UML:** `plantuml` o `archify`.
- **Código y relaciones:** `graphify`.
- **Video o multimedia:** `hyperframes*` + `media-use`.

Si hay duda entre dos Skills, cargar ambas antes de concluir. No se debe planificar seguridad, accesibilidad o rendimiento “de memoria” si la Skill correspondiente está disponible.

---

## 3. Ollama local como revisor complementario

### 3.1. Estado del entorno

- Ejecutable detectado: `C:\Users\alexa\AppData\Local\Programs\Ollama\ollama.exe`
- API local: `http://127.0.0.1:11434`
- Endpoint de modelos: `GET /api/tags`
- Endpoint de generación: `POST /api/generate`
- Endpoint de chat: `POST /api/chat`

Modelos detectados al 2026-12-08:

| Modelo | Tamaño | Uso sugerido |
|---|---:|---|
| `qwen3.5:4b` | 4.2B | Revisiones rápidas, resúmenes, clasificación, tareas con contexto largo. Es un modelo con “thinking”; para respuestas directas usar `think: false`. |
| `qwen3.8:27b` | 27.3B | Revisión profunda de planes y arquitectura; requiere timeout amplio. |
| `qwen3-coder:30b` | 30.5B | Revisión de código, parches, análisis técnico. |
| `deepseek-coder-v2:16b` | 15.7B | Alternativa para código y explicación técnica. |

> En la evaluación del 2026-12-08, una consulta a `qwen3.8:27b` con `stream: false` excedió un timeout de 120 s. No se debe presentar una revisión de Ollama como completada hasta recibir la respuesta. Para modelos grandes, usar timeout de 300–600 s o streaming.
>
> `qwen3.5:4b` respondió correctamente en ~5 s con `think: false` y `num_predict` suficiente. Si la respuesta llega vacía, probablemente el modelo consumió el límite en tokens de razonamiento: usar `think: false` o aumentar `num_predict`.

### 3.2. Cuándo usar Ollama

- **Sí:** segunda opinión sobre un plan, búsqueda de riesgos omitidos, redacción técnica, resumen de documentación no sensible, revisión de código local.
- **No:** decisiones finales sin verificación humana, envío de secretos, sustitución de pruebas reales, afirmaciones de seguridad sin evidencia.
- **Nunca enviar:** `.env`, tokens, contraseñas, hashes de contraseñas, OTP, cédulas, teléfonos, emails personales, bases SQLite, documentos clasificados o código con secretos embebidos.

### 3.3. Patrón de uso recomendado

1. Redactar el plan o la pregunta.
2. **Redactar/anonimizar** el contexto que se enviará.
3. Elegir modelo según costo/tiempo:
   - `qwen3.5:4b` para revisión rápida.
   - `qwen3-coder:30b` para código.
   - `qwen3.8:27b` para análisis profundo.
4. Ejecutar con timeout suficiente.
5. Contrastar la respuesta con el código, la documentación y las pruebas.
6. Indicar en la respuesta si Ollama respondió o si falló.

### 3.4. Ejemplos de invocación

**Listar modelos:**

```powershell
Invoke-RestMethod -Uri 'http://127.0.0.1:11434/api/tags'
```

**Revisión rápida:**

```powershell
$body = @{
  model = 'qwen3.5:4b'
  stream = $false
  think = $false
  options = @{ temperature = 0.1; num_predict = 200 }
  prompt = 'Revisa este plan y enumera riesgos omitidos en español: ...'
} | ConvertTo-Json -Depth 6

Invoke-RestMethod -Uri 'http://127.0.0.1:11434/api/generate' `
  -Method Post -ContentType 'application/json' -Body $body -TimeoutSec 120
```

**Revisión profunda con streaming y timeout amplio:**

```powershell
$body = @{
  model = 'qwen3.8:27b'
  stream = $true
  prompt = 'Analiza la arquitectura y detecta riesgos de integridad: ...'
} | ConvertTo-Json -Depth 6

Invoke-WebRequest -Uri 'http://127.0.0.1:11434/api/generate' `
  -Method Post -ContentType 'application/json' -Body $body -TimeoutSec 600
```

**Ver modelos cargados en memoria:**

```powershell
ollama ps
```

### 3.5. Reglas de honestidad

- Si Ollama no responde, decirlo.
- Si el modelo responde pero no se validó, indicar “revisión local no verificada”.
- No copiar texto de Ollama como decisión de arquitectura sin contraste con el repositorio.
- No incluir datos personales en el prompt.
- Si la respuesta llega vacía en un modelo con “thinking”, usar `think: false` o aumentar `num_predict`; no interpretar el vacío como una revisión válida.

### 3.6. Subagente local implementado

El proyecto incluye:

- `.opencode/agents/ollama-reviewer.md`
  - Subagente de solo lectura.
  - Modelo: `ollama/sgdo-reviewer:16k`, alias con contexto de 16K y salida máxima de 1.200 tokens.
  - Sin permisos de edición, shell, web ni subagentes.
  - Máximo 5 pasos para evitar rondas largas.
  - Salida estructurada: resumen, hallazgos por severidad, pruebas faltantes, ADR y riesgos residuales.
- `opencode.json`
  - Proveedor Ollama apuntando a `http://127.0.0.1:11434/v1`.
  - Timeouts moderados: 180 s de cabecera, 240 s entre chunks y 360 s total.
  - `reasoning_effort: "none"`, `temperature: 0.1` y `max_tokens: 1200` a nivel del modelo.
  - La configuración anterior de 5/10/15 minutos permitía que una revisión lenta se convirtiera en una tarea de decenas de minutos.
- `ollama/Modelfile.sgdo-reviewer`
  - Base: `qwen3.5:4b`.
  - `num_ctx 16384`, `num_predict 1200`, `temperature 0.1`.
  - Crear el alias con `npm run ollama:setup`.

Invocación:

```text
Usa el subagente ollama-reviewer para revisar este plan/cambio.
```

Verificación:

```powershell
opencode models | Select-String ollama
```

El subagente **no reemplaza** `npm test`, `npm run quality-gate`, `npm run build` ni la revisión humana. Su valor es detectar riesgos omitidos y ordenar hallazgos, no certificar el sistema.

---

## 4. Flujo de planificación de fase

Aplicar este flujo antes de implementar cualquier fase:

1. **Cargar Skills:** `archify` y `best-practices` como mínimo; añadir accesibilidad, rendimiento o SEO si la fase los toca.
2. **Leer documentación:** `README.md`, `ARCHITECTURE.md`, `docs/PRD.md`, SRS, TRD, esquema de datos, `SEGURIDAD_ACCESOS.md`, `TAREAS_IMPLEMENTACION.md` y ADRs.
3. **Trazar código:** rutas, servicios, middlewares, componentes y pruebas afectadas.
4. **Consultar Ollama opcionalmente:** enviar un resumen redactado, no el repositorio completo.
5. **Redactar el plan con:**
   - Objetivo y alcance.
   - Fuera de alcance.
   - Archivos por modificar.
   - Contratos de datos/API.
   - Migraciones y rollback.
   - Criterios de aceptación.
   - Pruebas automatizadas y manuales.
   - Riesgos y decisiones pendientes.
6. **No implementar en modo Plan.** Si el usuario pide ejecutar, cambiar de agente/modo.
7. **Pedir aprobación** de decisiones abiertas antes de tocar la base de datos o el esquema.

### Checklist de un plan aceptable

- [ ] Identifica las Skills usadas.
- [ ] Cita archivos y líneas relevantes.
- [ ] Distingue hechos comprobados de supuestos.
- [ ] Incluye migración y rollback si cambia el esquema.
- [ ] Incluye pruebas de autorización negativas.
- [ ] Incluye pruebas de integridad y concurrencia.
- [ ] Define qué no se hará en la fase.
- [ ] No promete “firma no repudiable” sin PKI.

---

## 5. Flujo de implementación

1. Confirmar el plan aprobado.
2. Implementar por bloques pequeños y verificables.
3. No mezclar refactors cosméticos con cambios de seguridad.
4. Ejecutar en orden:

```bash
npx tsc --noEmit
npm test
npm run quality-gate
npm run build
npm audit --omit=dev --audit-level=high
```

5. Probar el flujo real cuando aplique:
   - Health check.
   - Login autorizado y rechazado.
   - RBAC positivo y negativo.
   - Revocación de sesión.
   - Refrendo autorizado y denegado.
6. Actualizar documentación y ADR.
7. No declarar terminado si falla cualquier puerta.

### Invariantes de seguridad del proyecto

- Sin credenciales por defecto.
- Sin autenticación offline basada solo en identificador.
- RBAC y autorización en servidor, no solo en cliente.
- Nunca devolver `password_hash`, `password_salt`, `recovery_code` ni tokens internos.
- No cachear APIs autenticadas en el Service Worker.
- Las pruebas usan `scripts/run_tests.js` y base temporal.
- No versionar `.env`, bases SQLite, claves ni PII.
- La recuperación automática permanece deshabilitada hasta tener canal OTP seguro.

---

## 6. Flujo de auditoría y revisión

1. Cargar `web-quality-audit`, `best-practices`, `accessibility`, `performance`, `core-web-vitals` y `seo` según el alcance.
2. Medir, no estimar:
   - `npm audit`.
   - Tamaño del bundle (`dist/assets`).
   - Lighthouse/axe cuando el entorno lo permita.
   - Pruebas de rutas y autorización.
3. Contrastar documentación vs código.
4. Usar Ollama como segunda opinión sobre el informe redactado, sin datos sensibles.
5. Clasificar hallazgos por severidad: Crítico, Alto, Medio, Bajo.
6. Registrar evidencia y fecha.
7. No cerrar un hallazgo solo por cambiar documentación: exigir prueba.

---

## 7. Flujo de ADR

Toda decisión significativa debe quedar en `docs/adr/` con:

- Contexto y problema.
- Opciones evaluadas.
- Decisión.
- Consecuencias positivas y negativas.
- Riesgos y mitigaciones.
- Estado: propuesto, aprobado, reemplazado.
- Fecha y autores.

ADRs pendientes recomendados:

- `ADR-0002-sesiones-revocables.md`
- `ADR-0003-auditoria-append-only.md`
- `ADR-0004-refrendo-encadenado.md`
- `ADR-0005-politica-de-datos-personales-y-seeds.md`
- `ADR-0006-dependencias-externas-y-modo-air-gapped.md`

---

## 8. Flujo de documentación y diagramas

- Diagramas de arquitectura, flujo o estados: **archify**.
- Diagramas UML: **plantuml**.
- Figuras explicativas: **anatomy**.
- Videos o multimedia: **hyperframes** / **media-use**.
- Documentos operativos: Markdown en `docs/`.
- Actualizar `ARCHITECTURE.md`, `docs/03_ESQUEMA...`, `docs/SEGURIDAD_ACCESOS.md`, `TAREAS_IMPLEMENTACION.md` y `docs/AUDITORIA...` cuando cambie el diseño o el estado.
- No duplicar documentos maestros en la raíz y en el proyecto sin una razón: preferir una fuente canónica y enlaces.

---

## 9. Plantilla breve de prompt para Ollama

```text
Actúa como revisor técnico defensivo de un sistema institucional
React/Express/SQLite. Revisa el siguiente resumen y responde en español.

Objetivo:
[describir]

Contexto no sensible:
[resumen redactado]

Cambios propuestos:
[lista]

Busca:
1. Riesgos de seguridad.
2. Problemas de integridad o concurrencia.
3. Vacíos en pruebas.
4. Decisiones que deben quedar en un ADR.
5. Afirmaciones que no puedan sostenerse sin PKI o sin canal seguro.

No inventes datos. Si falta información, indícalo.
```

---

## 10. Registro de uso

Cuando se use una Skill o Ollama en una tarea relevante, dejar constancia en la respuesta o en el documento de evidencia:

| Fecha | Tarea | Skill / modelo | Resultado |
|---|---|---|---|
| 2026-12-08 | Auditoría técnica | web-quality-audit, accessibility, best-practices, performance, core-web-vitals, seo | Informe `docs/AUDITORIA_TECNICA_SGDO_VSCC.md` |
| 2026-12-08 | Plan Fase 1 | Archify | Plan de sesiones revocables, auditoría y refrendo encadenado |
| 2026-12-08 | Comprobación Ollama | `qwen3.8:27b` | API disponible; consulta de revisión agotó timeout de 120 s; no se usó como evidencia |
| 2026-12-08 | Revisión rápida de sesiones revocables | `qwen3.5:4b` con `think:false` | Respondió en ~5 s; identificó el riesgo de concurrencia/consistencia en SQLite. Respuesta local usada solo como segunda opinión. |
| 2026-12-08 | Subagente revisor local | `.opencode/agents/ollama-reviewer.md` + `opencode.json` | Creado subagente de solo lectura con `ollama/qwen3.5:4b` y timeouts locales. |
| 2026-12-08 | Smoke test del subagente | `opencode run --agent ollama-reviewer` | Respondió tras dos reintentos por timeout de cabecera de 120 s. Se ampliaron los timeouts a 300/600/900 s. La prueba valida ejecución, no calidad de revisión. |
| 2026-12-08 | Optimización del revisor local | `sgdo-reviewer:16k` | Se limitó contexto a 16K, salida a 1.200 tokens, 5 pasos y `reasoning_effort:none`; timeouts reducidos a 180/240/360 s. |
| 2026-12-08 | Smoke test del revisor optimizado | `opencode run --agent ollama-reviewer` con `sgdo-reviewer:16k` | Respondió `OK` dentro del timeout, sin la espera de ~32 minutos observada con el modelo sin contexto acotado. |

---

## 11. Regla final

**Ninguna fase se considera terminada por una respuesta convincente de un modelo.** Se considera terminada cuando:

1. El código compila.
2. Las pruebas pasan.
3. El quality gate pasa.
4. El build funciona.
5. La auditoría de dependencias está limpia.
6. La documentación y el ADR reflejan el cambio.
7. La evidencia está registrada.

Ollama y las Skills **aceleran el trabajo y mejoran la revisión**, pero no sustituyen la verificación en el repositorio.
