import { test, describe } from 'node:test';
import assert from 'node:assert';
import {
  PeriodCalendarService,
  getEpiWeekForIsoDate,
  getLastFridayOfMonth,
  getWeeksOfMonth,
  isLastFridayOfMonth,
  getIsoRangeForEpiWeek
} from '../../backend/services/periodCalendarService';
import {
  aggregateMonthlyValues,
  getMonthlyAggregationMethod
} from '../../src/utils/monthlyAggregation';

describe('Calendario institucional de periodos de captura', () => {
  const thursday = new Date('2026-12-17T15:00:00.000Z'); // Jueves 11:00 VET
  const friday = new Date('2026-12-18T15:00:00.000Z'); // Viernes 11:00 VET
  const fridayLate = new Date('2026-12-19T03:59:00.000Z'); // Viernes 23:59 VET
  const saturday = new Date('2026-12-19T04:00:00.000Z'); // Sábado 00:00 VET
  const lastFriday = new Date('2026-12-25T16:00:00.000Z'); // Último viernes 12:00 VET

  test('La zona horaria institucional se calcula en America/Caracas (UTC-4)', () => {
    const parts = PeriodCalendarService.getLocalParts(friday);
    assert.strictEqual(parts.dateIso, '2026-12-18');
    assert.strictEqual(parts.timeHHmm, '11:00');
    assert.strictEqual(parts.weekdayName, 'Viernes');
  });

  test('La captura semanal solo se habilita los viernes hasta las 23:59', () => {
    assert.strictEqual(PeriodCalendarService.validateWindow('SEMANAL', {}, thursday).allowed, false);
    assert.strictEqual(PeriodCalendarService.validateWindow('SEMANAL', {}, friday).allowed, true);
    assert.strictEqual(PeriodCalendarService.validateWindow('SEMANAL', {}, fridayLate).allowed, true);
    assert.strictEqual(PeriodCalendarService.validateWindow('SEMANAL', {}, saturday).allowed, false);
  });

  test('La captura diaria solo admite la fecha en curso; rechaza pasado y futuro', () => {
    const today = PeriodCalendarService.validateWindow('DIARIA', { fechaReferencia: '2026-12-18' }, friday);
    assert.strictEqual(today.allowed, true);

    const future = PeriodCalendarService.validateWindow('DIARIA', { fechaReferencia: '2026-12-19' }, friday);
    assert.strictEqual(future.allowed, false);
    assert.strictEqual(future.code, 'FECHA_FUTURA');

    const past = PeriodCalendarService.validateWindow('DIARIA', { fechaReferencia: '2026-12-17' }, friday);
    assert.strictEqual(past.allowed, false);
    assert.strictEqual(past.code, 'FUERA_DE_VENTANA');
  });

  test('El último viernes del mes se calcula y valida correctamente', () => {
    assert.strictEqual(getLastFridayOfMonth(2026, 12), '2026-12-25');
    assert.strictEqual(isLastFridayOfMonth('2026-12-25'), true);
    assert.strictEqual(isLastFridayOfMonth('2026-12-18'), false);
    assert.strictEqual(isLastFridayOfMonth('2026-12-24'), false);
  });

  test('La carga mensual directa solo se habilita el último viernes del mes', () => {
    const early = PeriodCalendarService.validateWindow('MENSUAL_DIRECTA', { fechaReferencia: '2026-12' }, friday);
    assert.strictEqual(early.allowed, false);

    const open = PeriodCalendarService.validateWindow('MENSUAL_DIRECTA', { fechaReferencia: '2026-12' }, lastFriday);
    assert.strictEqual(open.allowed, true);

    const wrongMonth = PeriodCalendarService.validateWindow('MENSUAL_DIRECTA', { fechaReferencia: '2026-11' }, lastFriday);
    assert.strictEqual(wrongMonth.allowed, false);
  });

  test('Las semanas del mes corresponden a los viernes del mes', () => {
    const weeks = getWeeksOfMonth(2026, 12);
    assert.strictEqual(weeks.length, 4);
    assert.deepStrictEqual(weeks.map(w => w.viernes), ['2026-12-04', '2026-12-11', '2026-12-18', '2026-12-25']);
    for (const week of weeks) {
      assert.strictEqual(week.periodoDesde.length, 10);
      assert.strictEqual(week.periodoHasta.length, 10);
    }
  });

  test('La semana epidemiológica y su rango de fechas son coherentes', () => {
    const info = getEpiWeekForIsoDate('2026-12-18');
    const range = getIsoRangeForEpiWeek(info.semana, info.ano);
    assert.strictEqual(range.viernesReferencia, info.viernesReferencia);
    assert.strictEqual(range.periodoDesde, info.periodoDesde);
    assert.strictEqual(range.periodoHasta, info.periodoHasta);
  });

  test('El snapshot de calendario expone las tres ventanas', () => {
    const snapshot = PeriodCalendarService.getCalendarSnapshot(lastFriday);
    assert.strictEqual(snapshot.esViernes, true);
    assert.strictEqual(snapshot.esUltimoViernesDelMes, true);
    assert.strictEqual(snapshot.ventanas.DIARIA.habilitada, true);
    assert.strictEqual(snapshot.ventanas.SEMANAL.habilitada, true);
    assert.strictEqual(snapshot.ventanas.MENSUAL_DIRECTA.habilitada, true);
    assert.ok(snapshot.semanasDelMes.length >= 4);
  });

  test('Métodos de consolidación mensual por indicador', () => {
    assert.strictEqual(getMonthlyAggregationMethod('IAAE'), 'PROMEDIO');
    assert.strictEqual(getMonthlyAggregationMethod('RCVE'), 'PROMEDIO');
    assert.strictEqual(aggregateMonthlyValues('PROMEDIO', [80, 90, 100]), 90);
    assert.strictEqual(aggregateMonthlyValues('SUMA', [10, 15]), 25);
    assert.strictEqual(aggregateMonthlyValues('ULTIMO_VALOR', [1, 2, 3]), 3);
    assert.strictEqual(aggregateMonthlyValues('DIRECTO', [91.5]), 91.5);
    assert.strictEqual(aggregateMonthlyValues('PROMEDIO', []), null);
  });
});
