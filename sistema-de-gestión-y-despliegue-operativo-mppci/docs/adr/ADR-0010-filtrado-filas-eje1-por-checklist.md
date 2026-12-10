# ADR-0010: Filtrado a Nivel de Fila del Instrumento Eje 1 por Checklist

**Fecha:** 2026-12-09
**Estado:** Aprobado
**Contexto Institucional:** Vicepresidencia Sectorial de Comunicación y Cultura (VSCC) — MIPPCI
**Autores:** Equipo de Arquitectura e Ingeniería de Software
**Relacionado:** ADR-0008 (pestañas del Eje 1 guiadas por checklist)

---

## 1. Contexto y Problema

El ADR-0008 resolvió qué **pestañas** del Eje 1 se habilitan según el checklist del
ente, pero no qué **filas** se muestran dentro de cada pestaña. El resultado era
inconsistente:

- La pestaña `1.B Radios` se habilitaba porque el ente tenía 5 indicadores `RAD-*`
  activos, pero la tabla renderizaba las 18 filas `RAD-001 … RAD-018`.
- Un operador de YVKE veía indicadores que su ente no declaró (`RAD-001…005`,
  `RAD-014…018`) y podía diligenciarlos.
- La cabecera anunciaba rangos fijos (“Códigos RAD-001 al RAD-018”) que ya no
  correspondían al checklist.

Esto viola la regla operativa: **un ente solo captura los indicadores que su
checklist declara activos**.

## 2. Decisión

Se introduce un filtro de fila basado en códigos, aplicado en la capa de
presentación del instrumento:

1. **Fuente única:** `getIndicatorsForEnte(enteId)` (checklist oficial o
   personalizado del ente).
2. **Filtro por código:** `buildEje1CodeFilter()` construye un `Set` normalizado
   (`trim().toUpperCase()`). `isEje1CodeEnabled()` decide si una fila se muestra.
3. **Sin checklist ⇒ sin filtro:** si el ente no resuelve o no tiene indicadores,
   el filtro es `null` y se conserva el instrumento completo (comportamiento de
   referencia para Super Admin sin simulación).
4. **Filas temáticas sin código:** los desgloses por temática, tipo de contenido,
   plataforma o entrevistado no son indicadores y se mantienen visibles.
5. **Índice original preservado:** las filas se filtran con
   `rows.map((row, idx) => ({ row, idx })).filter(...)`, de modo que
   `onChange(idx, ...)` sigue escribiendo en la posición correcta del estado.
6. **Conteos coherentes:** el contador de cada pestaña se calcula con
   `countEje1IndicatorsBySubTab()` sobre el checklist **intersectado** con los
   códigos que el instrumento puede capturar realmente.
7. **Transparencia de brechas:** si el checklist declarara indicadores sin formulario
   en el Eje 1, se muestra un aviso ámbar con la lista exacta, en lugar de
   ocultarlos silenciosamente. Con el catálogo actual (ADR-0011) no quedan
   brechas activas: todos los códigos del checklist tienen planilla.
8. **Reactividad:** el componente escucha `sgdo-checklist-updated` y recalcula
   checklist, filtro y conteos sin recargar la página.

### Matriz de responsabilidad del filtro

| Nivel | Responsable | Archivo |
|-------|-------------|---------|
| Decidir códigos activos | Utilidad pura | `src/utils/eje1ChecklistFilter.ts` |
| Resolver checklist del ente | Utilidad existente | `src/utils/enteIndicatorsMapping.ts` |
| Aplicar filtro y conteos | Contenedor del instrumento | `src/components/instrument/Eje1MediosInstrumentoCapture.tsx` |
| Ocultar filas y tablas vacías | Secciones del Eje 1 | `ImpresosSection`, `RadiosSection`, `AudiovisualesSection`, `DigitalesSection`, `RedesSocialesSection` |

## 3. Alternativas Evaluadas

- **Filtrar los arreglos en el contenedor antes de pasarlos a las secciones.**
  Descartado: rompe el mapeo de índices hacia `onChange`, porque el índice de la
  fila visible deja de coincidir con la posición en el estado.
- **Eliminar filas del estado global según el checklist.**
  Descartado: destruiría datos históricos de capturas previas y complicaría la
  persistencia y la idempotencia.
- **Ocultar solo las pestañas (ADR-0008).**
  Descartado: no resuelve el problema reportado; el ente seguía viendo filas
  ajenas dentro de una pestaña habilitada.
- **Derivar conteos del checklist sin verificar existencia de formulario.**
  Descartado: producía contadores que no coinciden con lo que el usuario ve.

## 4. Contratos y Compatibilidad

- No cambian endpoints, esquema SQLite ni el contrato de `FullWeeklyReport`.
- `Eje1InstrumentoData` conserva todas sus filas; el filtro es solo de render.
- Nuevas props opcionales en las secciones: `allowedCodes?: Eje1CodeFilter`.
  Su ausencia equivale a “sin filtro”, por lo que otros consumidores siguen
  funcionando igual.
- Reglas de validación de Excel y de importación no se modifican.

## 5. Consecuencias

- **Positivas:** lo mostrado equivale a lo declarado; se impide diligenciar
  indicadores no asignados; los conteos coinciden con las filas visibles; las
  brechas de formulario quedan explícitas.
- **Negativas:** los contadores de pestaña cambian respecto al ADR-0008
  (p. ej. YVKE pasa de `1.D = 4, 1.E = 2` a `1.D = 2, 1.E = 1` porque `STR-*` y
  `RED-ENG` no tienen planilla); requiere mantener sincronizada la lista de
  códigos capturables si se agregan nuevas planillas.

## 6. Verificación

- `tests/unit/eje1-checklist-filter.test.ts`: normalización, checklist vacío,
  códigos habilitados de YVKE/Ávila TV, filas sin código y conteo de visibles.
- `tests/unit/eje1-subsection-counts.test.ts`: conteos por subsección.
- `npx tsc --noEmit`
- `npm test` (116 pruebas, 24 suites)
- `npm run quality-gate`
- `npm run build`

## 7. Reversión

Cambios exclusivamente de frontend. Basta con retirar la prop `allowedCodes` en
`Eje1MediosInstrumentoCapture` para restaurar el render completo; no hay
migraciones ni datos que revertir.
