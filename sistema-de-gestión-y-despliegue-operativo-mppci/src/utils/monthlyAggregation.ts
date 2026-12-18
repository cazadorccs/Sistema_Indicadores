import { SCIC_INDICATORS_DATA, ScicIndicator } from '../data/scicIndicators';
import { ENTE_ID_TO_SCIC_NAME } from './enteIndicatorsMapping';

/**
 * Método de consolidación mensual por indicador.
 *
 * Los indicadores porcentuales, tasas, índices y coeficientes se consolidan por
 * PROMEDIO; los volúmenes y producción por SUMA; los estados operativos por
 * ÚLTIMO_VALOR; los indicadores de captura mensual directa se reportan tal cual.
 */
export type MonthlyAggregationMethod =
  | 'SUMA'
  | 'PROMEDIO'
  | 'ULTIMO_VALOR'
  | 'MAXIMO'
  | 'MINIMO'
  | 'DIRECTO'
  | 'NO_APLICA';

const EXPLICIT_METHODS: Record<string, MonthlyAggregationMethod> = {
  IEC: 'PROMEDIO',
  IRT: 'PROMEDIO',
  ICD: 'PROMEDIO',
  EE: 'PROMEDIO',
  IBS: 'PROMEDIO',
  TRMD: 'PROMEDIO',
  IAAE: 'PROMEDIO',
  IVI: 'PROMEDIO',
  TECP: 'PROMEDIO',
  RCVE: 'PROMEDIO',
  CAFM: 'PROMEDIO',
  ODNP: 'PROMEDIO',
  CPMS: 'PROMEDIO',
  TASS: 'PROMEDIO',
  ETNG: 'PROMEDIO',
  IRLG: 'PROMEDIO'
};

const METHOD_LABELS: Record<MonthlyAggregationMethod, string> = {
  SUMA: 'Suma de los valores del mes',
  PROMEDIO: 'Promedio de los valores del mes',
  ULTIMO_VALOR: 'Último valor aprobado del mes',
  MAXIMO: 'Valor máximo del mes',
  MINIMO: 'Valor mínimo del mes',
  DIRECTO: 'Captura mensual directa',
  NO_APLICA: 'No consolidable mensualmente'
};

export function findScicIndicator(codigo: string): ScicIndicator | undefined {
  const code = String(codigo || '').toUpperCase();
  return SCIC_INDICATORS_DATA.find(ind => ind.codigo.toUpperCase() === code);
}

export function getMonthlyAggregationMethod(
  codigo: string,
  indicator?: ScicIndicator
): MonthlyAggregationMethod {
  const code = String(codigo || '').toUpperCase();
  if (EXPLICIT_METHODS[code]) return EXPLICIT_METHODS[code];

  const ind = indicator || findScicIndicator(code);
  if (!ind) return 'PROMEDIO';
  if (ind.frecuencia === 'Mensual') return 'DIRECTO';

  const texto = `${ind.nombre} ${ind.descripcion}`.toLowerCase();
  const formula = ind.formula || '';
  const esRelativo =
    /(\*\s*100)|%/.test(formula) ||
    /tasa|índice|indice|porcentaje|ratio|coeficiente|promedio|participaci/i.test(texto);

  if (esRelativo) return 'PROMEDIO';
  if (/diferencia|tiempo|minuto|hora|retraso|desviaci|demora/i.test(texto)) return 'PROMEDIO';
  if (/total|suma|cantidad|número|numero|conteo|producci|emitid|notas|piezas|horas|vistas|alcance/i.test(texto)) {
    return 'SUMA';
  }
  return 'ULTIMO_VALOR';
}

export function describeMonthlyMethod(method: MonthlyAggregationMethod): string {
  return METHOD_LABELS[method] || METHOD_LABELS.PROMEDIO;
}

export function aggregateMonthlyValues(
  method: MonthlyAggregationMethod,
  values: number[]
): number | null {
  const valid = values.filter(v => Number.isFinite(v));
  if (valid.length === 0) return null;

  let result: number;
  switch (method) {
    case 'SUMA':
      result = valid.reduce((sum, value) => sum + value, 0);
      break;
    case 'PROMEDIO':
      result = valid.reduce((sum, value) => sum + value, 0) / valid.length;
      break;
    case 'ULTIMO_VALOR':
      result = valid[valid.length - 1];
      break;
    case 'MAXIMO':
      result = Math.max(...valid);
      break;
    case 'MINIMO':
      result = Math.min(...valid);
      break;
    case 'DIRECTO':
      result = valid[valid.length - 1];
      break;
    case 'NO_APLICA':
    default:
      return null;
  }

  return Math.round(result * 100) / 100;
}

/**
 * Indicadores oficiales por defecto de un ente según la matriz SCIC.
 */
export function getExpectedScicIndicators(enteId: string): ScicIndicator[] {
  const scicName = ENTE_ID_TO_SCIC_NAME[enteId];
  if (!scicName) return [];
  return SCIC_INDICATORS_DATA.filter(ind => ind.ente === scicName);
}
