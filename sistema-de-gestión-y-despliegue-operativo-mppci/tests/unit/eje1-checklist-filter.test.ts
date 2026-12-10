import { test, describe } from 'node:test';
import assert from 'node:assert';
import {
  buildEje1CodeFilter,
  isEje1CodeEnabled,
  normalizeEje1Code,
  countVisibleEje1Rows
} from '../../src/utils/eje1ChecklistFilter';
import { getIndicatorsForEnte } from '../../src/utils/enteIndicatorsMapping';

describe('Filtro de indicadores del Eje 1 por checklist', () => {
  test('Sin checklist no se filtra: se muestran todas las filas', () => {
    const filter = buildEje1CodeFilter([]);

    assert.strictEqual(filter, null);
    assert.strictEqual(isEje1CodeEnabled(filter, 'RAD-001'), true);
    assert.strictEqual(isEje1CodeEnabled(filter, 'IMP-017'), true);
  });

  test('El checklist de YVKE solo habilita sus códigos RAD, WEB y RED', () => {
    const filter = buildEje1CodeFilter(getIndicatorsForEnte('YVKE'));
    assert.ok(filter);

    // Radios activos del checklist de YVKE
    assert.strictEqual(isEje1CodeEnabled(filter, 'RAD-001'), true);
    // Indicadores de otras subsecciones quedan fuera
    assert.strictEqual(isEje1CodeEnabled(filter, 'IMP-001'), false);
    assert.strictEqual(isEje1CodeEnabled(filter, 'TV-001'), false);
  });

  test('El checklist de Ávila TV no habilita indicadores de Impresos ni Radios', () => {
    const filter = buildEje1CodeFilter(getIndicatorsForEnte('AVILA_TV'));
    assert.ok(filter);

    assert.strictEqual(isEje1CodeEnabled(filter, 'TV-001'), true);
    assert.strictEqual(isEje1CodeEnabled(filter, 'IMP-001'), false);
    assert.strictEqual(isEje1CodeEnabled(filter, 'RAD-001'), false);
  });

  test('La comparación normaliza mayúsculas y espacios', () => {
    const filter = buildEje1CodeFilter([{ codigo: ' rad-004 ' }]);

    assert.strictEqual(normalizeEje1Code(' rad-004 '), 'RAD-004');
    assert.strictEqual(isEje1CodeEnabled(filter, 'RAD-004'), true);
    assert.strictEqual(isEje1CodeEnabled(filter, 'rad-004'), true);
    assert.strictEqual(isEje1CodeEnabled(filter, 'RAD-005'), false);
  });

  test('Las filas temáticas sin código no se ocultan', () => {
    const filter = buildEje1CodeFilter([{ codigo: 'RAD-001' }]);
    assert.strictEqual(isEje1CodeEnabled(filter, undefined), true);
    assert.strictEqual(isEje1CodeEnabled(filter, ''), true);
  });

  test('countVisibleEje1Rows cuenta solo los códigos habilitados', () => {
    const filter = buildEje1CodeFilter([{ codigo: 'RAD-001' }, { codigo: 'RAD-003' }]);
    const rows = [
      { codigo: 'RAD-001' },
      { codigo: 'RAD-002' },
      { codigo: 'RAD-003' },
      { codigo: 'TV-001' }
    ];

    assert.strictEqual(countVisibleEje1Rows(filter, rows), 2);
    assert.strictEqual(countVisibleEje1Rows(null, rows), 4);
  });

  test('Un checklist sin códigos útiles no filtra', () => {
    const filter = buildEje1CodeFilter([{ codigo: '' }, { codigo: '   ' }]);
    assert.strictEqual(filter, null);
  });
});
