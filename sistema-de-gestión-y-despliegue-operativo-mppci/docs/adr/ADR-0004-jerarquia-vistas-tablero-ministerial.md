# ADR-0004: Jerarquía de Vistas del Tablero de la Máxima Autoridad

**Fecha:** 2026-12-09
**Estado:** Aprobado
**Contexto Institucional:** Vicepresidencia Sectorial de Comunicación y Cultura (VSCC) — MIPPCI
**Autores:** Equipo de Arquitectura e Ingeniería de Software

---

## 1. Contexto y Problema

El tablero C-Level concentraba en una sola pantalla el estado del corte, los ocho
macroindicadores, el sello de refrendo, las alertas presidenciales y los accesos a
los cuatro tableros de área. Aunque el ADR-0003 ya separó la navegación operativa
de los tableros especializados, dentro de la vista C-Level seguía existiendo una
densidad alta para una lectura ejecutiva. La Máxima Autoridad necesita responder
primero «¿qué está pasando y qué requiere mi atención?» sin recorrer toda la
instrumentación.

Además, el mapa operativo ya existía en el Tablero Principal (`ExecutiveDashboard`
+ `VenezuelaLeafletMap`) y no debía duplicarse.

## 2. Decisión

El tablero C-Level se organiza en tres vistas con jerarquía explícita:

1. **Resumen (vista inicial):**
   - Estado general del corte (semáforo, semana, fecha y estado de refrendo).
   - Hasta cuatro señales prioritarias: primero los indicadores fuera de meta y
     luego el KPI maestro IEC. El resto queda en un bloque expandible.
   - Solo las tres primeras contingencias, con severidad y acción requerida.
   - Estado compacto de certificación y acceso al refrendo cuando corresponda.
2. **Mapa:** reutiliza el componente `VenezuelaLeafletMap` con las mismas
   municipalidades, torres críticas y alertas del Tablero Principal. No se crea
   un segundo mapa.
3. **Áreas:** acceso jerárquico a Ciberdefensa, NOC, Digital y Medios.

El mapa se renderiza solo cuando la pestaña «Mapa» está activa. En el Tablero
Principal se agrega un acceso directo «Centro de Mando» visible únicamente para
`MAXIMA_AUTORIDAD`, de modo que la alternancia sea bidireccional.

Se reordena el menú lateral para que «Centro de Mando» aparezca primero dentro
del bloque «Tablero de control». El módulo inicial del sistema no cambia: sigue
siendo `DASHBOARD` para todos los perfiles, conforme a la prueba vigente de
`operational-stages`.

## 3. Alternativas Evaluadas

- **Mantener una sola pantalla con todo el contenido.** Descartado: no resuelve la
  densidad ni la lectura a primera vista.
- **Crear un tablero nuevo y retirar el C-Level.** Descartado: duplicaría lógica,
  modales de refrendo y contratos de API.
- **Duplicar el mapa dentro del C-Level.** Descartado: ya existe un componente
  reutilizable y mantener dos mapas elevaría el costo de mantenimiento.
- **Cambiar el módulo inicial de la Máxima Autoridad a C-Level.** Descartado en
  esta fase: contradice la prueba y el contrato actual de `getDefaultModuleForUser`.
  La alternancia se resuelve con el selector de vistas y el acceso directo.

## 4. Contratos y Compatibilidad

- No se modifican endpoints, esquemas de base de datos ni reglas RBAC.
- El refrendo, cierre de corte, historial de sellos y boletín conservan su
  comportamiento y sus validaciones en el servidor.
- `ExecutiveSinglePaneDashboard` recibe opcionalmente `municipalities`,
  `criticalTowers`, `opinionAlerts` y `systemConfig`; si no se envían, el mapa
  opera con listas vacías y el resto del tablero sigue funcionando.
- La vista de área sigue validando el acceso con el RBAC existente; el selector
  no concede permisos nuevos.

## 5. Consecuencias

- **Positivas:** lectura ejecutiva más corta, separación entre decisión y detalle,
  reutilización del mapa existente, menor carga inicial al no montar Leaflet hasta
  abrir la pestaña, y navegación bidireccional entre mapa y Centro de Mando.
- **Negativas:** los ocho macroindicadores requieren una acción explícita para
  verse completos; el reordenamiento del menú cambia la posición habitual de los
  tableros de área.
- **Accesibilidad:** las pestañas usan `role="tablist"`, `role="tab"`,
  `aria-selected`, `aria-controls` y paneles `role="tabpanel"`. Los estados se
  acompañan de texto («En meta», «Vigilar», «Requiere atención»), no solo color.

## 6. Verificación

- `npx tsc --noEmit`
- `npm test` (incluye pruebas de priorización de señales y descripción textual del semáforo)
- `npm run quality-gate`
- `npm run build`
- `npm audit --omit=dev --audit-level=high`

## 7. Reversión

La navegación y la presentación anteriores pueden restaurarse desde el historial
de Git. No hay cambios de base de datos ni de API que revertir.
