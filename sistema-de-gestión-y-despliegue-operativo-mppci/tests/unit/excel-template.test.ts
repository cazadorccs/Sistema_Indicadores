import { test, describe } from 'node:test';
import assert from 'node:assert';
import * as XLSX from 'xlsx';
import { ENTES_MIPCCI, INITIAL_REPORT_DATA } from '../../src/data/mockData';
import { INITIAL_EJE1_DATA } from '../../src/data/mockInstrumentData';
import {
  buildEnteExcelTemplateWorkbook,
  buildEnteExcelTemplateData,
  getIndicatorsForEnte,
  inferIndicatorDataType
} from '../../src/utils/enteIndicatorsMapping';
import {
  applyParsedDataToReport,
  buildExcelTemplateWorkbook,
  parseFlexibleNumberStrict,
  parseUploadedExcelFile,
  resolveTemplateEnteId
} from '../../src/utils/excelImportExportEngine';

const YVKE_CODES = [
  'RAD-001',
  'RAD-002',
  'RAD-004',
  'RAD-009',
  'RAD-014',
  'WEB-001',
  'WEB-004',
  'RED-001',
  'RED-ENG',
  'STR-001',
  'STR-002',
  'RED-002',
  'RED-003',
  'RED-004',
  'RED-005',
  'RED-006',
  'RED-007',
  'RED-008',
  'RED-009',
  'RED-010',
  'RED-011',
  'RED-012',
  'RED-013',
  'RED-014',
  'RED-015',
  'RED-016'
];

function yvkeEnte() {
  const ente = ENTES_MIPCCI.find(item => item.id === 'YVKE');
  assert.ok(ente, 'Debe existir YVKE en el catálogo de entes');
  return ente!;
}

function workbookRows(wb: XLSX.WorkBook): any[] {
  return XLSX.utils.sheet_to_json(wb.Sheets['Indicadores_Operativos'], { defval: '' }) as any[];
}

function replaceIndicatorRows(wb: XLSX.WorkBook, rows: any[]): void {
  const headers = Object.keys(rows[0] || {});
  wb.Sheets['Indicadores_Operativos'] = XLSX.utils.json_to_sheet(rows, { header: headers });
}

async function workbookToFile(wb: XLSX.WorkBook, name: string): Promise<File> {
  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  return new File([buffer], name, {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
}

describe('Plantilla Excel filtrada por ente', () => {
  test('YVKE genera exactamente sus 26 indicadores del checklist', () => {
    const ente = yvkeEnte();
    const indicators = getIndicatorsForEnte('YVKE');

    assert.strictEqual(indicators.length, 26);
    assert.deepStrictEqual(indicators.map(ind => ind.codigo), YVKE_CODES);

    const wb = buildEnteExcelTemplateWorkbook(ente, indicators, { semanaEpidemiologica: 35 });

    assert.deepStrictEqual(wb.SheetNames, [
      'Instrucciones_Uso',
      'Variables_Control',
      'Indicadores_Operativos'
    ]);

    const rows = workbookRows(wb);
    assert.strictEqual(rows.length, 26);
    assert.deepStrictEqual(rows.map(row => row['Código']), YVKE_CODES);

    const headers = Object.keys(rows[0]);
    assert.ok(headers.includes('Tipo de dato'));
    assert.ok(headers.includes('Rango válido'));
    assert.ok(headers.includes('Valor Logrado / Reportado'));

    const rad002 = rows.find(row => row['Código'] === 'RAD-002');
    assert.strictEqual(rad002['Tipo de dato'], 'Porcentaje');
    assert.strictEqual(rad002['Rango válido'], '0 a 100');
  });

  test('Los metadatos de validación distinguen enteros, decimales y porcentajes', () => {
    const ente = ENTES_MIPCCI.find(item => item.id === 'AVILA_TV');
    assert.ok(ente);
    const indicators = getIndicatorsForEnte('AVILA_TV');
    const data = buildEnteExcelTemplateData(ente!, indicators, { semanaEpidemiologica: 35 });

    const indexOf = (codigo: string) => indicators.findIndex(ind => ind.codigo === codigo);

    assert.strictEqual(data.rowValidations[indexOf('WEB-001')], 'integer');
    assert.strictEqual(data.rowValidations[indexOf('TV-001')], 'decimal');
    assert.strictEqual(data.rowValidations[indexOf('TV-003')], 'percentage');
    assert.strictEqual(data.rowValidations[indexOf('WEB-004')], 'decimal');
    assert.strictEqual(data.rowValidations[indexOf('RED-ENG')], 'percentage');
    assert.strictEqual(data.rowValidations[indexOf('STR-002')], 'decimal');
  });

  test('El generador del motor también respeta el ente y el orden de hojas', () => {
    const indicators = getIndicatorsForEnte('YVKE');
    const wb = buildExcelTemplateWorkbook(undefined, { enteId: 'YVKE', indicators });

    assert.deepStrictEqual(wb.SheetNames, [
      'Instrucciones_Uso',
      'Variables_Control',
      'Indicadores_Operativos'
    ]);
    assert.strictEqual(workbookRows(wb).length, 26);
  });

  test('La importación valida porcentajes, códigos ajenos y valores no numéricos', async () => {
    const ente = yvkeEnte();
    const indicators = getIndicatorsForEnte('YVKE');
    const wb = buildEnteExcelTemplateWorkbook(ente, indicators, { semanaEpidemiologica: 35 });

    const rows = workbookRows(wb);
    const rad001 = rows.find(row => row['Código'] === 'RAD-001');
    const rad002 = rows.find(row => row['Código'] === 'RAD-002');
    const rad009 = rows.find(row => row['Código'] === 'RAD-009');
    const web001 = rows.find(row => row['Código'] === 'WEB-001');
    const web004 = rows.find(row => row['Código'] === 'WEB-004');
    const rad004 = rows.find(row => row['Código'] === 'RAD-004');

    rad001['Valor Logrado / Reportado'] = '24';
    rad002['Valor Logrado / Reportado'] = '120';
    rad009['Valor Logrado / Reportado'] = '10,5';
    web001['Valor Logrado / Reportado'] = 'no-numérico';
    web004['Valor Logrado / Reportado'] = '-1';
    rad004['Código'] = 'TV-001';

    replaceIndicatorRows(wb, rows);

    const file = await workbookToFile(wb, 'YVKE_SEM35.xlsx');
    const result = await parseUploadedExcelFile(file, {
      expectedEnteId: 'YVKE',
      expectedIndicators: indicators
    });

    const parsedRad001 = result.items.find(item => item.codigo === 'RAD-001');
    const parsedRad002 = result.items.find(item => item.codigo === 'RAD-002');
    const parsedRad009 = result.items.find(item => item.codigo === 'RAD-009');
    const parsedWeb001 = result.items.find(item => item.codigo === 'WEB-001');
    const parsedWeb004 = result.items.find(item => item.codigo === 'WEB-004');
    const foreign = result.items.find(item => item.codigo === 'TV-001');

    assert.strictEqual(parsedRad001?.valor, 24);
    assert.strictEqual(parsedRad001?.status, 'MAPPEADO');
    assert.strictEqual(parsedRad002?.status, 'ADVERTENCIA');
    assert.strictEqual(parsedRad009?.status, 'ADVERTENCIA');
    assert.strictEqual(parsedWeb001?.status, 'ADVERTENCIA');
    assert.strictEqual(parsedWeb004?.status, 'ADVERTENCIA');
    assert.strictEqual(foreign?.status, 'NO_MAPPEADO');

    assert.ok(result.errors.some(error => error.includes('porcentaje')));
    assert.ok(result.errors.some(error => error.includes('no es un número válido')));
    assert.ok(result.errors.some(error => error.includes('entero')));
    assert.ok(result.errors.some(error => error.includes('negativa')));
    assert.ok(result.warnings.some(warning => warning.includes('no pertenece al ente')));

    const updated = applyParsedDataToReport(
      { ...INITIAL_REPORT_DATA, eje1Data: INITIAL_EJE1_DATA },
      result
    );
    assert.strictEqual(updated.scicValues?.['RAD-001'], 24);
    const rad001Row = updated.eje1Data?.radios.alcance.find(row => row.codigo === 'RAD-001');
    assert.strictEqual(rad001Row?.logrado, 24);
  });

  test('El parser distingue vacío, número válido y texto inválido', () => {
    assert.deepStrictEqual(parseFlexibleNumberStrict(''), { value: 0, valid: true, empty: true });
    assert.deepStrictEqual(parseFlexibleNumberStrict('98,5'), { value: 98.5, valid: true, empty: false });
    assert.strictEqual(parseFlexibleNumberStrict('abc').valid, false);
    assert.strictEqual(parseFlexibleNumberStrict('1.250,50').value, 1250.5);
  });

  test('La inferencia marca como porcentaje las tasas y fórmulas *100', () => {
    const indicators = getIndicatorsForEnte('YVKE');
    const rad002 = indicators.find(ind => ind.codigo === 'RAD-002');
    const redEng = indicators.find(ind => ind.codigo === 'RED-ENG');

    assert.strictEqual(inferIndicatorDataType(rad002!).esPorcentaje, true);
    assert.strictEqual(inferIndicatorDataType(redEng!).esPorcentaje, true);
  });

  test('La vista simulada de TELESUR prevalece sobre el reporte VTV', () => {
    const telesurUser = {
      enteAdscrito: 'TELESUR',
      rolSistema: 'SALA_OPERATIVA_ENTE'
    };

    assert.strictEqual(
      resolveTemplateEnteId({
        currentUser: telesurUser,
        reportEnteId: 'VTV',
        selectedEnteId: 'VTV'
      }),
      'TELESUR'
    );

    assert.strictEqual(
      resolveTemplateEnteId({
        currentUser: { enteAdscrito: 'VSCC', rolSistema: 'SUPER_ADMIN' },
        reportEnteId: 'VTV'
      }),
      'VTV'
    );

    assert.strictEqual(
      resolveTemplateEnteId({
        currentUser: { enteAdscrito: 'VSCC', rolSistema: 'SUPER_ADMIN' },
        reportEnteId: 'VTV',
        selectedEnteId: 'TELESUR'
      }),
      'TELESUR'
    );
  });
});
