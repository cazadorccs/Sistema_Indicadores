# ADR-0009: Validación Real de Celdas Excel y Bloqueo de Importación

**Fecha:** 2026-12-09
**Estado:** Aprobado
**Contexto Institucional:** Vicepresidencia Sectorial de Comunicación y Cultura (VSCC) — MIPPCI
**Autores:** Equipo de Arquitectura e Ingeniería de Software

---

## 1. Contexto y Problema

Las columnas “Tipo de dato” y “Rango válido” de la plantilla eran solo texto
informativo. Las celdas de **Valor Logrado** y **Meta Semanal** aceptaban cualquier
contenido: texto en campos numéricos, porcentajes mayores a 100, valores negativos
o decimales en indicadores enteros. La importación tampoco bloqueaba todos esos
casos, por lo que una fila inválida podía llegar al reporte.

SheetJS Community no escribe validaciones de datos en `.xlsx`; la propiedad
`!dataValidation` no persiste al guardar el archivo.

## 2. Decisión

Se incorporan `write-excel-file` y
`@onparallel/write-excel-file-data-validation` para generar el `.xlsx` con
validaciones reales de Excel:

- **Porcentaje:** decimal entre 0 y 100.
- **Entero:** número entero mayor o igual a 0.
- **Decimal / Numérico:** número mayor o igual a 0.
- Las validaciones se aplican a **Valor Logrado / Reportado** (columna J) y
  **Meta Semanal** (columna K), fila por fila.
- La hoja `Variables_Control` valida la semana epidemiológica como entero entre
  1 y 53.
- Los campos vacíos se permiten (`allowBlank`), porque un indicador puede no
  aplicar en la semana.
- Las observaciones siguen siendo texto libre.

Además, el importador repite la validación con el tipo inferido del catálogo SCIC,
no con la columna “Tipo de dato” del archivo (que puede editarse):

- Rechaza texto no numérico.
- Rechaza valores negativos.
- Rechaza porcentajes fuera de 0–100.
- Rechaza decimales en indicadores enteros.
- Aplica las mismas reglas a la meta.
- Marca la fila como `ADVERTENCIA`, muestra fila, código y motivo.
- **Bloquea “Aplicar y Cargar al Sistema”** mientras existan errores.

El CSV no admite validaciones dentro del archivo; se valida al importarlo con las
mismas reglas.

## 3. Alternativas Evaluadas

- **Mantener solo la validación al importar.** Descartado: el usuario descubre el
  error después de llenar el archivo.
- **Usar ExcelJS en el frontend.** Descartado por peso y posibles polyfills de
  Node; `write-excel-file` es browser-first y se carga de forma diferida.
- **Inyectar XML de validación manualmente en el ZIP.** Descartado por fragilidad
  y mantenimiento.
- **Confiar en la columna “Tipo de dato” del archivo.** Descartado: es editable y
  podría desactivar la validación.

## 4. Contratos y Compatibilidad

- Se agregan las dependencias `write-excel-file` y
  `@onparallel/write-excel-file-data-validation`.
- La generación del `.xlsx` se carga mediante `import()` dinámico; el bundle
  principal no incorpora el generador ni la validación.
- `buildEnteExcelTemplateData` centraliza las filas y el tipo de validación; lo
  usan el libro de SheetJS y el generador validado.
- `downloadExcelTemplate` pasa a ser asíncrona; los llamadores usan `void`.
- El CSV conserva el flujo anterior y depende de la validación al importar.
- No se modifican endpoints ni esquemas de base de datos.

## 5. Consecuencias

- **Positivas:** el archivo rechaza valores inválidos antes de la importación; el
  sistema bloquea filas con error; la validación no depende de una columna
  editable; el bundle principal no crece por la nueva librería.
- **Negativas:** se añaden dos dependencias; copiar y pegar en Excel puede omitir
  la validación de celda, por lo que la validación al importar sigue siendo
  obligatoria; el CSV no lleva validaciones embebidas.
- **Compatibilidad:** Excel, LibreOffice y visores compatibles interpretan las
  reglas OOXML generadas.

## 6. Verificación

- `tests/unit/validated-excel-template.test.ts`: el `.xlsx` contiene reglas
  `whole`, `decimal` y `between`, con `sqref` en J/K y en la semana.
- `tests/unit/excel-template.test.ts`: importación rechaza texto, porcentaje
  101 %, decimal 10,5 en entero y valores negativos.
- `npx tsc --noEmit`
- `npm test`
- `npm run quality-gate`
- `npm run build`

## 7. Reversión

Los cambios son de frontend y dependencias. Puede volver a generarse el `.xlsx`
con SheetJS desde el historial de Git y retirar las dos dependencias. No hay
migraciones ni datos que revertir.
