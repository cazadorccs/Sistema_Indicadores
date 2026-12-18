# 12 — Separación de Roles y Simplificación de UI (SGDO-VSCC)

**Fuentes verificadas:** `src/App.tsx`, `src/components/UserManagementPanel.tsx`, `src/components/EnteCaptureModule.tsx`, `src/components/DataCaptureModule.tsx`, `src/components/CapturaWorkflowPanel.tsx`, `src/utils/capturePermissions.ts`, `src/utils/operationalStages.ts`, `docs/AUDITORIA_TECNICA_SGDO_VSCC.md`.

---

## 1. Diagnóstico de interfaz

- La SPA organiza la operación en tres etapas: (1) Formularios Oficiales de captura, (2) Tablero Principal y mapa, (3) Cumplimiento por Frecuencia SCIC. El Tablero C-Level y los tableros especializados quedan reservados a `MINISTRO`/`MAXIMA_AUTORIDAD`; `SUPER_ADMIN` solo los revisa mediante simulación explícita.
- El módulo de captura por ente (`EnteCaptureModule.tsx`) muestra ahora:
  - banner de calendario institucional y estado de ventanas;
  - pestañas **Diaria (Hoy · 23:59)**, **Semanal (Viernes)** bloqueada fuera del viernes y **Mensual (Consolidado · solo lectura)**;
  - bloque **Mensual directo** editable solo el último viernes;
  - resumen semanal de valores diarios aprobados.
- El módulo **Documentación Institucional** (`DocsViewer.tsx`) lista y lee documentos dentro de la SPA con render Markdown seguro, búsqueda y navegación entre archivos; los diagramas HTML y el portal se abren en pestaña nueva.
- Los campos y acciones se deshabilitan si el usuario no es `OPERADOR_ENTE` del ente; la autorización definitiva es de servidor.
- El panel RACI (`CapturaWorkflowPanel.tsx`) separa claramente estado, historial, envío, observación/aprobación y bandeja de revisión.

## 2. Matriz de vistas por rol

| Vista / acción | `SUPER_ADMIN` | `MINISTRO` | `VICEMINISTRO` | `DIRECTOR_GENERAL` | `COORDINADOR_INDICADORES_ENTE` | `OPERADOR_ENTE` | `AUTORIDAD_ENTE` | `AUDITOR_ENTE` / `AUDITOR_CONTRALOR` |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| Captura diaria/semanal/mensual directa | Apoyo | ❌ | Apoyo | Permisos | ❌ | ✅ su ente | ❌ | ❌ |
| Enviar a revisión | Apoyo | ❌ | ❌ | ❌ | ❌ | ✅ su ente | ❌ | ❌ |
| Aprobar / observar captura | ❌ | ❌ | ❌ | ❌ | ✅ su ente (no autor) | ❌ | ❌ | ❌ |
| Consultar estado e historial | ✅ | ✅ | ✅ | ✅ | ✅ su ente | ✅ su ente | ✅ su ente | ✅ su ente / global |
| Consolidado mensual (solo lectura) | ✅ | ✅ | ✅ | ✅ | ✅ su ente | ✅ su ente | ✅ su ente | ✅ su ente / global |
| Generar / aprobar consolidado mensual | ✅ | ❌ | ✅ | ❌ | ✅ su ente | ❌ | ❌ | ❌ |
| Cierre de corte semanal | ✅ | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Refrendo ministerial | ❌ | ✅ exacto | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Tableros C-Level / especializados | Simulación | ✅ | Permisos | Permisos | ❌ | ❌ | ❌ | ❌ |
| Gestión de usuarios / asignaciones RACI | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Auditoría / verificación de cadena | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |

## 3. Separación de responsabilidades en UI

- Roles de ente en el panel: badges `R`, `C/A`, `I`, `C/I` para hacer explícita la responsabilidad.
- El autor de una captura ve aviso de separación de funciones si intenta revisar la propia; el servidor bloquea con `403`.
- El bloque mensual directo aparece dentro del formulario del viernes solo cuando aplica la ventana; el consolidado no ofrece edición de valores.
- El selector **Simular Rol** en Gestión de Usuarios se abrió por clic (evita cierre por `hover`), con `aria-haspopup`, `aria-expanded`, cierre por clic fuera y `Escape`.

## 4. Ergonomía, modales, scroll y accesibilidad

Objetivo de diseño: **WCAG 2.2 AA** (no certificado aún; se requiere auditoría con axe/Lighthouse y pruebas manuales).

Buenas prácticas aplicadas y pendientes:
- **Foco y teclado:** botones nativos; pendiente focus trap sistemático en todos los modales y restauración de foco (hallazgo A6 de auditoría histórica).
- **Etiquetas:** usar `label htmlFor`/`id` en formularios; pendiente completar en `LoginModule` y formularios heredados.
- **Contraste:** paleta slate/blue/emerald/amber/rose de alta legibilidad; evitar depender solo del color (se usan iconos/etiquetas).
- **Movimiento:** respetar `prefers-reduced-motion` en portal y documentación; pendiente en algunos componentes de captura.
- **Scroll y modales:** contenedores con `max-h` y `overflow-y-auto`; sticky bottom bar en captura; revisar trampa de foco y cierre con Escape en modales heredados.
- **Objetivos táctiles:** se recomienda ≥ 44×44 px en controles móviles (deuda en botones de 28 px de `App.tsx`).
- **Sin recursos externos obligatorios:** el portal `docs/index.html` es autocontenido; el CSP de producción aún permite fuentes/teselas externas (deuda air-gapped).

## 5. Evidencias de calidad

- `npx tsc --noEmit` sin errores.
- `npm run build` correcto (Vite + esbuild).
- Pruebas unitarias/seguridad: 147 pruebas / 28 suites.
- Auditorías previas y hallazgos: [AUDITORIA_TECNICA_SGDO_VSCC.md](AUDITORIA_TECNICA_SGDO_VSCC.md) §A6 y [11_BITACORA_AUDITORIA_Y_PROMPTS_SDD.md](11_BITACORA_AUDITORIA_Y_PROMPTS_SDD.md).

## 6. Referencias
- [10_MANUAL_DE_USUARIO.md](10_MANUAL_DE_USUARIO.md) · [SEGURIDAD_ACCESOS.md](SEGURIDAD_ACCESOS.md) · [13_PLAN_DE_MEJORAS_Y_HOJA_DE_RUTA_TECNICA.md](13_PLAN_DE_MEJORAS_Y_HOJA_DE_RUTA_TECNICA.md) · [index.html](index.html)
