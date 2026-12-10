# ADR-0003: Flujo Operativo en Tres Etapas y Reserva del Tablero Especializado

**Fecha:** 2026-12-08
**Estado:** Aprobado
**Contexto Institucional:** Vicepresidencia Sectorial de Comunicación y Cultura (VSCC) — MIPPCI
**Autores:** Equipo de Arquitectura e Ingeniería de Software

---

## 1. Contexto y Problema
La navegación acumulaba módulos de captura, tableros especializados, catálogo, auditoría y administración en un mismo nivel. Para un usuario operativo resultaba difícil identificar el orden de trabajo, y los tableros especializados podían interpretarse como parte de la operación cotidiana. Además, algunos tableros ejecutivos estaban disponibles para perfiles que no correspondían a la Máxima Autoridad.

## 2. Decisión
Se establece un flujo operativo visible de tres etapas:

1. **Formularios Oficiales para Recabar Información:** captura de indicadores de gestión y despliegue operativo, conforme al checklist del ente. Incluye el acceso a la planilla y a la gestión del checklist.
2. **Tablero Principal:** mapa con levantamiento y recolección de información operativa. El detalle ampliado queda detrás de un control explícito para reducir la carga visual inicial.
3. **Cumplimiento por Frecuencia SCIC:** vista independiente para indicadores diarios, semanales, mensuales y estratégicos.

El **Tablero de control especializado** (C-Level, Ciberdefensa, NOC, Digital y Operatividad) se reserva a la **Máxima Autoridad**:

- Se muestra en el menú solo si el usuario autenticado tiene `raciRole = MAXIMA_AUTORIDAD` o `rolSistema = MINISTRO`.
- La navegación directa a esos módulos se bloquea con la guarda RBAC del cliente.
- El buscador Pinpointer oculta esos destinos para los demás perfiles.
- El `SUPER_ADMIN` no hereda el acceso; puede revisarlo únicamente mediante la simulación explícita de un usuario `MINISTRO`.

## 3. Alternativas Evaluadas
- **Mantener todos los módulos en un único nivel.** Descartado: no resuelve la ambigüedad entre operación y supervisión especializada.
- **Ocultar los tableros especializados solo con CSS.** Descartado: la navegación directa seguiría expuesta.
- **Eliminar los tableros especializados.** Descartado: siguen siendo necesarios para la Máxima Autoridad.
- **Crear permisos nuevos en la base de datos para las etapas.** Descartado en esta fase: las etapas 2 y 3 se apoyan en el permiso `DASHBOARD` existente y la etapa 1 en la autorización de captura vigente; no se requiere migración.

## 4. Contratos y Compatibilidad
- No se modifican endpoints ni esquemas de base de datos.
- Los módulos existentes siguen disponibles en «Herramientas y Módulos de Apoyo» según sus permisos.
- La captura continúa limitada por el checklist del ente y por el RBAC del servidor.
- El tablero de cumplimiento deja de presentar porcentajes simulados: muestra «sin dato» hasta que exista un corte consolidado con valores capturados.

## 5. Consecuencias
- **Positivas:** experiencia más clara, menos ruido visual, separación explícita entre operación y supervisión especializada, y mayor coherencia con la matriz RBAC.
- **Negativas:** los usuarios con un solo permiso ven etapas restringidas; los tableros especializados requieren simulación para el `SUPER_ADMIN`.
- **Documentación:** se actualizan `docs/PRD.md`, `docs/01_ESPECIFICACION_REQUISITOS_SRS.md`, `docs/SEGURIDAD_ACCESOS.md`, `docs/TAREAS_IMPLEMENTACION.md` y `ARCHITECTURE.md`.

## 6. Verificación
- Pruebas unitarias de acceso por etapa y reserva del tablero especializado.
- `npx tsc --noEmit`, `npm test`, `npm run quality-gate`, `npm run build` y `npm audit --omit=dev --audit-level=high`.

## 7. Reversión
La navegación anterior puede restaurarse desde el historial de Git. No hay cambios de base de datos que revertir.
