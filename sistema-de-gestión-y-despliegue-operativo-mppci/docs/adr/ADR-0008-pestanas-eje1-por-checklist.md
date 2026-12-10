# ADR-0008: Pestañas de Eje 1 Guiadas por el Checklist del Ente

**Fecha:** 2026-12-09
**Estado:** Aprobado
**Contexto Institucional:** Vicepresidencia Sectorial de Comunicación y Cultura (VSCC) — MIPPCI
**Autores:** Equipo de Arquitectura e Ingeniería de Software

---

## 1. Contexto y Problema

El instrumento de Eje 1 mostraba seis subsecciones con contadores fijos y todas
habilitadas, sin importar el checklist real del ente. Un operador de Ávila TV veía
pestañas de Impresos, Radios y Compuestos aunque su ente solo tuviera indicadores
de TV, Digitales y Redes. Además, la cabecera de la planilla incluía una
calculadora SCIC y un mensaje auxiliar que ya no correspondían al flujo operativo.

## 2. Decisión

Las subsecciones del Eje 1 se calculan a partir de
`getIndicatorsForEnte(enteId)`, que respeta el checklist oficial o personalizado:

- `1.A Impresos`: códigos `IMP-*`.
- `1.B Radios`: códigos `RAD-*`.
- `1.C Audiovisuales / TV`: códigos `TV-*`.
- `1.D Digitales`: códigos `WEB-*`, `STR-*`, `DIG-*`.
- `1.E Redes`: códigos `RED-*` (incluye `RED-ENG`).
- `1.F Compuestos`: códigos `CMP-*`, `COMP-*`, `IDMG`.

Cada pestaña muestra a la derecha el número de indicadores activos. Si el conteo
es cero, la pestaña queda deshabilitada y no puede seleccionarse. Si la pestaña
preferida por el tipo de ente no tiene indicadores, se selecciona la primera
subsección habilitada.

Cuando no hay ente o checklist disponible (por ejemplo, Super Admin sin
simulación), se conservan los contadores de referencia y todas las pestañas
permanecen habilitadas.

También se eliminaron de la planilla de captura:

- El botón **Calculadora SCIC** de la cabecera.
- El mensaje **“Los módulos no asignados a su Ente permanecen ocultos…”**.

La calculadora contextual por indicador del módulo de ente se conserva.

## 3. Alternativas Evaluadas

- **Mantener contadores fijos.** Descartado: no refleja el checklist y permite
  abrir secciones sin indicadores.
- **Mostrar el total del ente en la pestaña principal.** Descartado: duplica el
  conteo y confunde, porque un mismo ente puede tener indicadores en TV, Digitales
  y Redes.
- **Ocultar las pestañas sin indicadores.** Descartado: el usuario necesita ver
  el mapa completo del instrumento y entender qué secciones no aplican.

## 4. Contratos y Compatibilidad

- No se modifican endpoints, base de datos ni el contrato de captura.
- `getIndicatorsForEnte` sigue siendo la fuente única del checklist.
- El componente acepta `userEnte` o resuelve el ente desde `control.enteAdscrito`.
- Las pestañas deshabilitadas usan `disabled`, `aria-disabled` y un título
  explicativo.
- Las subsecciones con indicadores siguen renderizando sus formularios actuales.

## 5. Consecuencias

- **Positivas:** la planilla refleja el checklist real; Ávila TV muestra 1.C = 4,
  1.D = 4 y 1.E = 2; YVKE muestra 1.B = 5, 1.D = 4 y 1.E = 2; se evita abrir
  secciones vacías; la cabecera queda más limpia.
- **Negativas:** un checklist vacío deja todas las subsecciones deshabilitadas;
  el usuario debe solicitar la asignación al administrador.

> **Actualización (ADR-0010 y ADR-0011):** el filtrado a nivel de fila ajusta los
> conteos para que coincidan con los formularios realmente disponibles, y el
> catálogo SCIC se completó con TV-014…TV-019 y RED-002…RED-016. Con el estado
> actual, YVKE muestra 1.B = 5, 1.D = 4 y 1.E = 17; Ávila TV y TELESUR muestran
> 1.C = 10, 1.D = 4 y 1.E = 17. Ver `docs/adr/ADR-0010-filtrado-filas-eje1-por-checklist.md`
> y `docs/adr/ADR-0011-completado-catalogo-eje1.md`.

## 6. Verificación

- `tests/unit/eje1-subsection-counts.test.ts`: conteos de Ávila TV, YVKE, TELESUR
  y checklist vacío; primera subsección habilitada.
- `npx tsc --noEmit`
- `npm test`
- `npm run quality-gate`
- `npm run build`

## 7. Reversión

Los cambios son de frontend. Puede restaurarse la barra fija anterior desde el
historial de Git. No hay migraciones ni datos que revertir.
