import type { Sheet } from 'write-excel-file/browser';
import type { DataValidationSheetOptions } from '@onparallel/write-excel-file-data-validation';
import type { EnteInfo } from '../types';
import type { ScicIndicator } from '../data/scicIndicators';
import {
  buildEnteExcelTemplateData,
  type EnteTemplateControl,
  type TemplateValidationKind
} from './enteIndicatorsMapping';

type ValidatedSheet = Sheet<any> & DataValidationSheetOptions;

const COLUMN_VALOR = 10;
const COLUMN_META = 11;

function buildValidationRule(
  kind: TemplateValidationKind,
  row: number,
  column: number
): any {
  const cellRange = {
    from: { row, column },
    to: { row, column }
  };

  if (kind === 'percentage') {
    return {
      cellRange,
      validation: {
        type: 'decimal',
        operator: '...',
        value: 0,
        value2: 100,
        allowBlank: true,
        errorTitle: 'Porcentaje inválido',
        error: 'Ingrese un porcentaje entre 0 y 100, sin el símbolo %.',
        inputTitle: 'Porcentaje',
        input: 'Valor entre 0 y 100.'
      }
    };
  }

  if (kind === 'integer') {
    return {
      cellRange,
      validation: {
        type: 'integer',
        operator: '>=',
        value: 0,
        allowBlank: true,
        errorTitle: 'Entero inválido',
        error: 'Ingrese un número entero mayor o igual a 0.',
        inputTitle: 'Número entero',
        input: 'Sin decimales, mayor o igual a 0.'
      }
    };
  }

  return {
    cellRange,
    validation: {
      type: 'decimal',
      operator: '>=',
      value: 0,
      allowBlank: true,
      errorTitle: 'Número inválido',
      error: 'Ingrese un número mayor o igual a 0.',
      inputTitle: 'Número',
      input: 'Mayor o igual a 0.'
    }
  };
}

export interface DownloadValidatedTemplateOptions {
  ente: EnteInfo;
  indicators: ScicIndicator[];
  control?: EnteTemplateControl;
  currentValues?: Record<string, number | string>;
  fileName: string;
}

/**
 * Construye las hojas de la plantilla con las reglas de validación de Excel.
 * Se separa del download para poder verificarla en pruebas.
 */
export function buildValidatedExcelSheets(
  options: Omit<DownloadValidatedTemplateOptions, 'fileName'>
): ValidatedSheet[] {
  const data = buildEnteExcelTemplateData(
    options.ente,
    options.indicators,
    options.control,
    options.currentValues
  );

  const rules: any[] = [];

  data.rowValidations.forEach((kind, index) => {
    const row = index + 2;
    rules.push(buildValidationRule(kind, row, COLUMN_VALOR));
    rules.push(buildValidationRule(kind, row, COLUMN_META));
  });

  const instructionsSheet: ValidatedSheet = {
    sheet: 'Instrucciones_Uso',
    data: [['Paso', 'Instrucción'], ...data.instructionRows],
    columns: [{ width: 8 }, { width: 105 }],
    stickyRowsCount: 1
  };

  const controlSheet: ValidatedSheet = {
    sheet: 'Variables_Control',
    data: [['Parámetro', 'Valor', 'Instrucción'], ...data.controlRows],
    columns: [{ width: 32 }, { width: 48 }, { width: 55 }],
    stickyRowsCount: 1,
    dataValidation: [
      {
        cellRange: { from: { row: 5, column: 2 }, to: { row: 5, column: 2 } },
        validation: {
          type: 'integer',
          operator: '...',
          value: 1,
          value2: 53,
          allowBlank: false,
          errorTitle: 'Semana inválida',
          error: 'Ingrese un número entero entre 1 y 53.',
          inputTitle: 'Semana Epidemiológica',
          input: 'Número entero de 1 a 53.'
        }
      }
    ]
  };

  const indicatorsSheet: ValidatedSheet = {
    sheet: 'Indicadores_Operativos',
    data: [data.indicatorHeaders, ...data.indicatorRows],
    columns: [
      { width: 12 },
      { width: 40 },
      { width: 10 },
      { width: 12 },
      { width: 22 },
      { width: 26 },
      { width: 26 },
      { width: 14 },
      { width: 18 },
      { width: 22 },
      { width: 14 },
      { width: 38 }
    ],
    stickyRowsCount: 1,
    dataValidation: rules
  };

  return [instructionsSheet, controlSheet, indicatorsSheet];
}

/**
 * Genera la plantilla .xlsx con validaciones reales de Excel en las columnas
 * Valor Logrado y Meta Semanal.
 */
export async function downloadValidatedExcelTemplate(
  options: DownloadValidatedTemplateOptions
): Promise<void> {
  const sheets = buildValidatedExcelSheets(options);

  const [writeModule, validationModule] = await Promise.all([
    import('write-excel-file/browser'),
    import('@onparallel/write-excel-file-data-validation')
  ]);

  await writeModule.default(
    sheets,
    { worker: false, features: [validationModule.default] } as any
  ).toFile(options.fileName);
}
