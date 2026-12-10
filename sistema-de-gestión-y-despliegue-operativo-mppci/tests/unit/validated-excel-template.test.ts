import { test, describe } from 'node:test';
import assert from 'node:assert';
import writeXlsxFile from 'write-excel-file/node';
import dataValidation from '@onparallel/write-excel-file-data-validation';
import { unzipSync } from 'fflate';
import { ENTES_MIPCCI } from '../../src/data/mockData';
import { getIndicatorsForEnte } from '../../src/utils/enteIndicatorsMapping';
import { buildValidatedExcelSheets } from '../../src/utils/validatedExcelTemplate';

function decodeFile(files: Record<string, Uint8Array>, name: string): string {
  const file = files[name];
  assert.ok(file, `Debe existir ${name} en el archivo XLSX`);
  return new TextDecoder().decode(file);
}

describe('Plantilla XLSX con validaciones reales de Excel', () => {
  test('Escribe reglas de entero, decimal y porcentaje en valor y meta', async () => {
    const ente = ENTES_MIPCCI.find(item => item.id === 'AVILA_TV');
    assert.ok(ente);
    const indicators = getIndicatorsForEnte('AVILA_TV');
    const sheets = buildValidatedExcelSheets({ ente: ente!, indicators });

    const buffer = await writeXlsxFile(sheets as any, {
      features: [dataValidation]
    }).toBuffer();

    const files = unzipSync(new Uint8Array(buffer as ArrayBuffer));
    const indicatorsXml = decodeFile(files, 'xl/worksheets/sheet3.xml');
    const controlXml = decodeFile(files, 'xl/worksheets/sheet2.xml');

    assert.ok(indicatorsXml.includes('<dataValidations'), 'La hoja de indicadores debe tener validaciones');
    assert.ok(indicatorsXml.includes('type="whole"'));
    assert.ok(indicatorsXml.includes('type="decimal"'));
    assert.ok(indicatorsXml.includes('operator="between"'));
    assert.ok(indicatorsXml.includes('sqref="J2:J2"'));
    assert.ok(indicatorsXml.includes('sqref="K2:K2"'));
    assert.ok(indicatorsXml.includes('sqref="J3:J3"'));
    assert.ok(indicatorsXml.includes('sqref="K3:K3"'));

    assert.ok(controlXml.includes('<dataValidations'), 'La hoja de control debe validar la semana');
    assert.ok(controlXml.includes('operator="between"'));
    assert.ok(controlXml.includes('sqref="B5:B5"'));
  });

  test('Una plantilla sin indicadores no genera reglas de indicadores', async () => {
    const ente = ENTES_MIPCCI.find(item => item.id === 'AVILA_TV');
    assert.ok(ente);
    const sheets = buildValidatedExcelSheets({ ente: ente!, indicators: [] });

    const buffer = await writeXlsxFile(sheets as any, {
      features: [dataValidation]
    }).toBuffer();

    const files = unzipSync(new Uint8Array(buffer as ArrayBuffer));
    const indicatorsXml = decodeFile(files, 'xl/worksheets/sheet3.xml');

    assert.ok(!indicatorsXml.includes('<dataValidations'));
  });
});
