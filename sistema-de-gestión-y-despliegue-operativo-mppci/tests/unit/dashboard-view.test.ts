import { test, describe } from 'node:test';
import assert from 'node:assert';
import { selectPriorityMacroIndicators, describeSemaforo } from '../../src/utils/dashboardView';
import type { MacroIndicadorCLevel } from '../../src/types';

function macro(overrides: Partial<MacroIndicadorCLevel> & Pick<MacroIndicadorCLevel, 'id' | 'codigo'>): MacroIndicadorCLevel {
  return {
    nombre: `Indicador ${overrides.id}`,
    descripcionCorta: 'Descripción de prueba',
    valor: 90,
    unidad: '%',
    meta: 80,
    deltaSemanaAnterior: 1,
    semaforo: 'VERDE',
    responsableArea: 'Área de prueba',
    ...overrides
  };
}

const SAMPLE: MacroIndicadorCLevel[] = [
  macro({ id: 'MACRO-01', codigo: 'IEC', valor: 84.2, semaforo: 'VERDE' }),
  macro({ id: 'MACRO-02', codigo: 'IRT', valor: 96.1, semaforo: 'VERDE' }),
  macro({ id: 'MACRO-03', codigo: 'ICD', valor: 72.8, semaforo: 'AMARILLO' }),
  macro({ id: 'MACRO-04', codigo: 'EE', valor: 8.7, semaforo: 'VERDE' }),
  macro({ id: 'MACRO-05', codigo: 'IBS', valor: 34.5, semaforo: 'ROJO' })
];

describe('Vista breve del tablero ministerial', () => {
  test('Prioriza los indicadores fuera de meta antes que los verdes', () => {
    const selected = selectPriorityMacroIndicators(SAMPLE, 2);
    assert.deepStrictEqual(
      selected.map(item => item.codigo),
      ['ICD', 'IBS']
    );
  });

  test('Incluye el KPI maestro IEC cuando no hay suficientes alertas', () => {
    const selected = selectPriorityMacroIndicators(SAMPLE, 3);
    assert.strictEqual(selected[0].codigo, 'ICD');
    assert.strictEqual(selected[1].codigo, 'IBS');
    assert.strictEqual(selected[2].codigo, 'IEC');
  });

  test('Nunca devuelve más elementos que el límite solicitado', () => {
    assert.strictEqual(selectPriorityMacroIndicators(SAMPLE, 4).length, 4);
    assert.strictEqual(selectPriorityMacroIndicators(SAMPLE, 1).length, 1);
    assert.strictEqual(selectPriorityMacroIndicators(SAMPLE, 0).length, 0);
  });

  test('No duplica indicadores aunque cumplan varias prioridades', () => {
    const onlyIec = [macro({ id: 'UNICO', codigo: 'IEC', semaforo: 'ROJO' })];
    const selected = selectPriorityMacroIndicators(onlyIec, 4);
    assert.strictEqual(selected.length, 1);
    assert.strictEqual(selected[0].id, 'UNICO');
  });

  test('Tolera datos nulos o vacíos', () => {
    assert.deepStrictEqual(selectPriorityMacroIndicators(null, 4), []);
    assert.deepStrictEqual(selectPriorityMacroIndicators(undefined, 4), []);
    assert.deepStrictEqual(selectPriorityMacroIndicators([], 4), []);
  });

  test('Describe el semáforo con texto, no solo color', () => {
    assert.strictEqual(describeSemaforo('VERDE'), 'En meta');
    assert.strictEqual(describeSemaforo('AMARILLO'), 'Vigilar');
    assert.strictEqual(describeSemaforo('ROJO'), 'Requiere atención');
  });
});
