import { test, describe } from 'node:test';
import assert from 'node:assert';
import { getIndicatorsForEnte } from '../../src/utils/enteIndicatorsMapping';
import {
  countEje1IndicatorsBySubTab,
  firstEnabledEje1SubTab
} from '../../src/utils/eje1SubsectionCounts';

describe('Conteo de indicadores por subsección del Eje 1', () => {
  test('Ávila TV distribuye sus 31 indicadores en TV, Digitales y Redes', () => {
    const indicators = getIndicatorsForEnte('AVILA_TV');
    const counts = countEje1IndicatorsBySubTab(indicators);

    assert.strictEqual(indicators.length, 31);
    assert.deepStrictEqual(counts, {
      '1A_IMPRESOS': 0,
      '1B_RADIOS': 0,
      '1C_AUDIOVISUALES': 10,
      '1D_DIGITALES': 4,
      '1E_REDES': 17,
      '1F_COMPUESTOS': 0
    });
    assert.strictEqual(firstEnabledEje1SubTab(counts), '1C_AUDIOVISUALES');
  });

  test('YVKE distribuye sus 26 indicadores en Radios, Digitales y Redes', () => {
    const indicators = getIndicatorsForEnte('YVKE');
    const counts = countEje1IndicatorsBySubTab(indicators);

    assert.strictEqual(indicators.length, 26);
    assert.deepStrictEqual(counts, {
      '1A_IMPRESOS': 0,
      '1B_RADIOS': 5,
      '1C_AUDIOVISUALES': 0,
      '1D_DIGITALES': 4,
      '1E_REDES': 17,
      '1F_COMPUESTOS': 0
    });
    assert.strictEqual(firstEnabledEje1SubTab(counts), '1B_RADIOS');
  });

  test('TELESUR mantiene habilitadas TV, Digitales y Redes', () => {
    const counts = countEje1IndicatorsBySubTab(getIndicatorsForEnte('TELESUR'));

    assert.strictEqual(counts['1A_IMPRESOS'], 0);
    assert.strictEqual(counts['1B_RADIOS'], 0);
    assert.strictEqual(counts['1C_AUDIOVISUALES'], 10);
    assert.strictEqual(counts['1D_DIGITALES'], 4);
    assert.strictEqual(counts['1E_REDES'], 17);
    assert.strictEqual(firstEnabledEje1SubTab(counts), '1C_AUDIOVISUALES');
  });

  test('Un checklist vacío no habilita ninguna subsección', () => {
    const counts = countEje1IndicatorsBySubTab([]);

    assert.ok(Object.values(counts).every(count => count === 0));
    assert.strictEqual(firstEnabledEje1SubTab(counts), null);
  });
});
