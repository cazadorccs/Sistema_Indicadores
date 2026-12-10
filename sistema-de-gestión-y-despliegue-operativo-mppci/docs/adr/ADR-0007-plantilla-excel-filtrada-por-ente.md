# ADR-0007: Plantilla Excel Filtrada por Ente y Validación de Importación

**Fecha:** 2026-12-09
**Estado:** Aprobado
**Contexto Institucional:** Vicepresidencia Sectorial de Comunicación y Cultura (VSCC) — MIPPCI
**Autores:** Equipo de Arquitectura e Ingeniería de Software

---

## 1. Contexto y Problema

La plantilla de Carga Masiva Excel/CSV incluía un conjunto genérico de indicadores
y no respetaba el checklist del ente que descargaba el archivo. Además, el orden
de las hojas era distinto al necesario para la operación y el usuario debía
transcribir códigos y nombres, lo que aumentaba los errores de tipeo.

Se requiere que la plantilla:

1. Presente las hojas en el orden **Instrucciones_Uso → Variables_Control →
   Indicadores_Operativos**.
2. Incluya únicamente los indicadores del checklist del ente del usuario. Por
   ejemplo, YVKE debe recibir sus 11 indicadores de Eje 1 y no los 267 del catálogo.
3. Reduzca la transcripción manual y valide los valores antes de aplicarlos.

## 2. Decisión

La plantilla se genera a partir de `getIndicatorsForEnte(enteId)`, que respeta el
checklist oficial o personalizado del ente. El libro se construye con
`buildEnteExcelTemplateWorkbook` y contiene:

1. **Instrucciones_Uso:** pasos, ente, ejes, cantidad de indicadores, reglas de
   porcentaje/decimales y advertencia de no modificar códigos ni filas.
2. **Variables_Control:** ente, código, siglas, semana, fechas, responsable,
   cédula, correo, región, ejes y total de indicadores. El ente queda precargado.
3. **Indicadores_Operativos:** código, indicador, eje, frecuencia, dimensión,
   fórmula, variables, tipo de dato, rango válido, valor reportado, meta y
   observaciones.

Los códigos, nombres, fórmulas y tipos se precargan. El usuario solo diligencia
valor, meta y observaciones. La columna **Tipo de dato / Rango válido** indica si
se espera un entero, decimal o porcentaje de 0 a 100.

La importación recibe `expectedEnteId` y `expectedIndicators`:

- Rechaza códigos que no pertenecen al ente seleccionado.
- Distingue celda vacía, número válido y texto inválido.
- Advierte porcentajes fuera de 0 a 100.
- Compara el ente de `Variables_Control` con el ente esperado.
- Las filas con error no se aplican; se muestran advertencias y errores en el
  modal antes de confirmar.

Los valores SCIC se guardan en `FullWeeklyReport.scicValues` y, cuando existe una
fila equivalente en `eje1Data`, también se sincronizan por código.

## 3. Alternativas Evaluadas

- **Mantener la plantilla genérica.** Descartado: mezcla indicadores de otros
  entes y obliga a transcribir códigos.
- **Filtrar solo por eje.** Descartado: un eje puede incluir indicadores de varios
  entes y no refleja el checklist específico.
- **Bloquear celdas con protección de Excel.** Limitado por la librería actual;
  se sustituye por columnas precargadas, instrucciones y validación en el
  servidor/cliente al importar.
- **Agregar una hoja de catálogo auxiliar.** Descartado: el requisito pide tres
  hojas y el catálogo ya está en el sistema.

## 4. Contratos y Compatibilidad

- No se modifican endpoints ni esquemas de base de datos.
- `FullWeeklyReport` incorpora el campo opcional `scicValues` para conservar los
  valores importados que no tienen fila propia en `eje1Data`.
- `downloadExcelTemplate` acepta opciones `{ enteId, indicators }`; las llamadas
  anteriores siguen funcionando y usan el ente del reporte.
- `parseUploadedExcelFile` acepta `{ expectedEnteId, expectedIndicators }`; sin
  esas opciones mantiene el comportamiento anterior.
- El CSV contiene solo la hoja `Indicadores_Operativos`; el nombre del archivo
  incluye el ente.

## 5. Consecuencias

- **Positivas:** menos errores de tipeo, plantilla acorde al checklist del ente,
  lectura clara del orden de trabajo, validación temprana de porcentajes y
  códigos ajenos, y conservación de valores SCIC sin fila en `eje1Data`.
- **Negativas:** los archivos antiguos con códigos de otros entes se marcarán como
  no mapeados; el usuario debe descargar la plantilla de su ente. La librería
  actual no escribe validaciones nativas de Excel, por lo que la validación se
  refuerza en la importación.

## 6. Verificación

- `tests/unit/excel-template.test.ts`:
  - YVKE genera exactamente 11 indicadores.
  - Orden de hojas correcto.
  - Prefiltrado por ente en el generador del motor.
  - Detección de porcentaje fuera de rango, valor no numérico y código ajeno.
  - Sincronización en `scicValues` y `eje1Data`.
- `npx tsc --noEmit`
- `npm test`
- `npm run quality-gate`
- `npm run build`
- `npm audit --omit=dev --audit-level=high`

## 7. Reversión

Los cambios son aditivos y de frontend. Puede restaurarse la plantilla genérica
desde el historial de Git. No hay migraciones ni datos que revertir.
