# ADR-0011: Completado del Catálogo SCIC del Eje 1 (Equipamiento Audiovisual y Redes Sociales)

**Fecha:** 2026-12-09
**Estado:** Aprobado
**Contexto Institucional:** Vicepresidencia Sectorial de Comunicación y Cultura (VSCC) — MIPPCI
**Autores:** Equipo de Arquitectura e Ingeniería de Software
**Relacionado:** ADR-0007 (plantilla Excel por ente), ADR-0008 y ADR-0010 (Eje 1 por checklist)

---

## 1. Contexto y Problema

El instrumento de captura del Eje 1 ya renderizaba tablas para
**Equipamiento y Logística Audiovisual** (TV-014…TV-019) y para
**Producción Táctica / Red de Creadores Aliados** (RED-002…RED-016), pero esas
planillas nunca aparecían en la captura porque sus códigos **no existían en el
catálogo maestro SCIC**.

Consecuencia: `getIndicatorsForEnte()` (fuente del checklist y de la plantilla
Excel) nunca devolvía esos códigos, el filtro de filas del ADR-0010 los ocultaba
y el aviso de brechas los listaba como “sin formulario”. El ente no podía
declararlos ni capturarlos.

## 2. Decisión

Completar el catálogo `src/data/scicIndicators.ts` con los códigos oficiales
faltantes del Eje 1, tomados de la documentación institucional
(`Indicadores_Eje 1_Medios de Comunicacion e Informacion.docx`, secciones 1.C y 1.E).

### 2.1 Equipamiento y Logística Audiovisual (1.C)

| Código | Indicador | Frecuencia | Variables / Fórmula |
|--------|-----------|------------|---------------------|
| TV-014 | Unidades móviles de producción operativas | Semanal | Operativas / Total × 100 |
| TV-015 | Cámaras de producción disponibles | Semanal | Disponibles / Total × 100 |
| TV-016 | Equipos de edición operativos | Semanal | Operativos / Total × 100 |
| TV-017 | Plantas de emergencia | Semanal | Operativas / Total × 100 |
| TV-018 | Personal técnico disponible | Semanal | Disponibles / Plantilla × 100 |
| TV-019 | Personal en campo (producción) | Diaria | Suma |

Asignados a los 4 entes de televisión: TVES, Ávila TV, TELESUR y C.A.V.T.V
(24 entradas, `SCIC-268`…`SCIC-291`).

### 2.2 Redes Sociales — Producción Táctica y Creadores Aliados (1.E)

Se incorporan `RED-002`…`RED-016` con la dimensión “Ecosistema Redes Sociales”:

| Código | Indicador |
|--------|-----------|
| RED-002 | Formato video (Reels/TikTok/Shorts) |
| RED-003 | Formato publicación (imagen/texto) |
| RED-004 | Formato estático (Infografías, flyers, carruseles) |
| RED-005 | Contenido radial digitalizado |
| RED-006 | Pases en vivo |
| RED-007 | Producción propia |
| RED-008 | Cobertura en campamentos transitorios |
| RED-009 | Cobertura en operaciones de rescate |
| RED-010 | Piezas pautadas (Ley Resorte) |
| RED-011 | Investigaciones especiales |
| **RED-012** | **Creadores activos** |
| **RED-013** | **Vistas generadas por difusión en redes aliadas** |
| **RED-014** | **Articulación con medios privados** |
| **RED-015** | **Campañas colaborativas** |
| **RED-016** | **Hashtags monitorizados** |

Asignados a los 13 entes que ya tenían `RED-001` en la matriz
(195 entradas, `SCIC-292`…`SCIC-486`).

### 2.3 Indicador derivado RED-ENG

`RED-ENG` (Tasa de Engagement cross-platform) no es una fila discreta sino la
fila **TOTAL** de la matriz de canales. Para que el filtro del ADR-0010 lo trate
correctamente:

- `RedesRowKpisCanales` admite `codigo?: string`.
- La fila `TOTAL (Cross-Platform)` lleva `codigo: 'RED-ENG'`.
- `RedesSocialesSection` filtra la matriz con `isEje1CodeEnabled` (las filas por
  plataforma, sin código, permanecen visibles).

## 3. Alternativas Evaluadas

- **Dejar las planillas sin códigos en el catálogo.** Descartado: el checklist no
  puede declarar lo que el catálogo no conoce; el ente no podría capturarlos.
- **Agregar los códigos solo a un ente “representativo”.** Descartado: los 13
  entes con redes y los 4 de TV operan esas planillas; el checklist personalizado
  permite desactivarlas si no aplican.
- **Modelar RED-ENG como columna calculada sin código.** Descartado: impide
  filtrar la fila TOTAL por checklist y mantener el conteo exacto.
- **Duplicar filas de planilla por ente.** Descartado: el instrumento es único y
  se filtra por código; duplicar rompería la idempotencia de captura.

## 4. Contratos y Compatibilidad

- `SCIC_INDICATORS_DATA` crece de 267 a **486** entradas; el tipo `ScicIndicator`
  no cambia.
- `getIndicatorsForEnte()` devuelve ahora los códigos nuevos para los entes
  afectados, por lo que cambian los conteos por subsección (ver §5).
- La plantilla Excel por ente incluye automáticamente las nuevas filas, con
  validación inferida (porcentajes y enteros).
- No hay cambios de endpoints, SQLite ni de `FullWeeklyReport`.

## 5. Consecuencias

- **Positivas:** desaparece la brecha “sin formulario”; el ente puede declarar y
  capturar equipamiento audiovisual y toda la red de creadores aliados; la
  plantilla Excel y la captura quedan alineadas con la documentación oficial.
- **Negativas / impacto:** aumentan los indicadores por ente y los conteos de
  pestaña:

| Ente | Total checklist | 1.C Audiovisuales | 1.D Digitales | 1.E Redes |
|------|-----------------|-------------------|----------------|-----------|
| YVKE | 26 | 0 | 4 | **17** |
| Ávila TV | 31 | **10** | 4 | **17** |
| TELESUR | 31 | **10** | 4 | **17** |
| VTV | 38 | **10** | 4 | **17** |

El checklist es personalizable: un ente que no opere alguna planilla puede
desactivarla y el filtro del ADR-0010 la ocultará.

## 6. Verificación

- `tests/unit/eje1-subsection-counts.test.ts`: conteos actualizados (YVKE 26,
  Ávila TV 31, TELESUR 31; 1.E = 17).
- `tests/unit/excel-template.test.ts`: la plantilla de YVKE genera 26 filas con
  los códigos RED-002…RED-016 incluidos.
- `tests/unit/eje1-checklist-filter.test.ts`: filtrado por código.
- `npx tsc --noEmit` · `npm test` (116 pruebas, 24 suites) · `npm run quality-gate`
  · `npm run build`.

## 7. Reversión

Revertir el commit restaura el catálogo anterior (267 entradas). No hay
migraciones de datos: las capturas guardadas conservan sus valores y el filtro
volvería a ocultar las filas sin código en catálogo.
