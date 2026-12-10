import * as XLSX from 'xlsx';
import { SCIC_INDICATORS_DATA, ScicIndicator } from '../data/scicIndicators';
import { EnteInfo } from '../types';

/**
 * Mapeo oficial entre ID / Siglas del Ente y el nombre registrado en la Matriz SCIC de 267 Indicadores
 */
export const ENTE_ID_TO_SCIC_NAME: Record<string, string> = {
  // Televisión
  'VTV': 'C.A. Venezolana de Televisión (C.A.V.T.V)',
  'TELESUR_VEN': 'La Nueva Televisión del Sur Venezuela, C.A.',
  'TELESUR': 'La Nueva Televisión del Sur (TELESUR)',
  'TVES': 'Fundación Televisora Venezolana Social (TVES)',
  'AVILA_TV': 'Fundación Ávila TV',
  'VILLA_CINE': 'Fundación La Villa del Cine',
  'AMAZONIA_FILMS': 'Fundación Amazonia Films',
  'AVN': 'Agencia Venezolana de Noticias, C.A. (AVN, C.A)',

  // Radio
  'RNV': 'Radio Nacional de Venezuela, C.A. (RNV)',
  'YVKE': 'Radio Mundial, C.A. (YVKE)',
  'YVKE_ZULIA': 'Radio Zulia, C.A.',
  'YVKE_MARGARITA': 'Radio Margarita, C.A.',
  'YVKE_ANDES': 'Radio Los Andes, C.A.',
  'LRDS': 'La Radio del Sur, C.A. (LRDS)',
  'FRM': 'Fundación Radio Miraflores (FRM)',

  // Plataformas y Regulación
  'REDTV': 'Red Tv, C.A. (REDTV)',
  'CONATEL': 'CONATEL',

  // Despachos y Viceministerios Centrales
  'VM_GESTION_COM': 'Viceministerio de Gestión Comunicacional',
  'VM_PLANIF_ESTRAT': 'Viceministerio de Planificación y Estrategia Comunicacional',
  'VM_COM_INFO': 'Viceministerio de Comunicación e Información'
};

const STORAGE_KEY_PREFIX = 'SGDO_CUSTOM_CHECKLIST_ENTE_';

/**
 * Obtiene los indicadores oficiales asignados por defecto a un Ente Adscrito en la matriz SCIC
 */
export function getDefaultIndicatorsForEnte(enteIdOrName: string): ScicIndicator[] {
  if (!enteIdOrName) return [];

  const scicName = ENTE_ID_TO_SCIC_NAME[enteIdOrName];
  if (scicName) {
    return SCIC_INDICATORS_DATA.filter(i => i.ente === scicName);
  }

  // Búsqueda flexible por texto parcial
  const needle = enteIdOrName.toLowerCase().trim();
  const matched = SCIC_INDICATORS_DATA.filter(i => {
    const e = i.ente.toLowerCase();
    return e.includes(needle) || needle.includes(e);
  });

  if (matched.length > 0) return matched;

  // Fallback si es ente rector central (muestra los de viceministerios)
  if (enteIdOrName === 'MPPCI_CENTRAL' || enteIdOrName === 'VSCC') {
    return SCIC_INDICATORS_DATA.filter(i => i.eje.includes('4') || i.ente.includes('Viceministerio'));
  }

  return [];
}

/**
 * Obtiene los IDs de indicadores personalizados guardados en almacenamiento local para un Ente
 */
export function getCustomEnteIndicatorIds(enteId: string): string[] | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${enteId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {
    console.error('Error leyendo checklist personalizado de ente:', e);
  }
  return null;
}

/**
 * Guarda la lista de IDs de indicadores activos para un Ente
 */
export function saveEnteCustomIndicatorIds(enteId: string, indicatorIds: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}${enteId}`, JSON.stringify(indicatorIds));
    window.dispatchEvent(new CustomEvent('sgdo-checklist-updated', { detail: { enteId, indicatorIds } }));
  } catch (e) {
    console.error('Error guardando checklist personalizado de ente:', e);
  }
}

/**
 * Restablece el checklist de un Ente a sus indicadores oficiales predeterminados
 */
export function resetEnteCustomIndicatorIds(enteId: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(`${STORAGE_KEY_PREFIX}${enteId}`);
    window.dispatchEvent(new CustomEvent('sgdo-checklist-updated', { detail: { enteId } }));
  } catch (e) {
    console.error('Error restableciendo checklist de ente:', e);
  }
}

/**
 * Conmuta (activa o desactiva) un indicador para un Ente determinado
 */
export function toggleEnteIndicator(enteId: string, indicatorId: string): string[] {
  const currentIndicators = getIndicatorsForEnte(enteId);
  const currentIds = currentIndicators.map(i => i.id);
  const exists = currentIds.includes(indicatorId);

  let newIds: string[];
  if (exists) {
    newIds = currentIds.filter(id => id !== indicatorId);
  } else {
    newIds = [...currentIds, indicatorId];
  }

  saveEnteCustomIndicatorIds(enteId, newIds);
  return newIds;
}

/**
 * Comprueba si un indicador específico está actualmente marcado/activo para un Ente
 */
export function isIndicatorMarkedForEnte(enteId: string, indicatorId: string): boolean {
  const currentIndicators = getIndicatorsForEnte(enteId);
  return currentIndicators.some(i => i.id === indicatorId);
}

/**
 * Obtiene los indicadores que NO están marcados para un Ente (disponibles para activar)
 */
export function getUnmarkedIndicatorsForEnte(enteId: string): ScicIndicator[] {
  const markedIndicators = getIndicatorsForEnte(enteId);
  const markedIds = new Set(markedIndicators.map(i => i.id));
  return SCIC_INDICATORS_DATA.filter(i => !markedIds.has(i.id));
}

/**
 * Obtiene los indicadores oficiales o activos asignados a un Ente Adscrito
 * Si existe un checklist personalizado para el Ente, lo utiliza; si no, recurre a los predeterminados.
 */
export function getIndicatorsForEnte(enteIdOrName: string): ScicIndicator[] {
  if (!enteIdOrName) return [];

  const customIds = getCustomEnteIndicatorIds(enteIdOrName);
  if (customIds !== null) {
    return SCIC_INDICATORS_DATA.filter(i => customIds.includes(i.id));
  }

  return getDefaultIndicatorsForEnte(enteIdOrName);
}

/**
 * Resumen de indicadores del Ente por frecuencia
 */
export interface EnteIndicatorsStats {
  total: number;
  semanales: number;
  diarias: number;
  mensuales: number;
  otras: number;
}

export function getEnteIndicatorsStats(enteIdOrName: string): EnteIndicatorsStats {
  const indicators = getIndicatorsForEnte(enteIdOrName);
  return {
    total: indicators.length,
    semanales: indicators.filter(i => i.frecuencia === 'Semanal').length,
    diarias: indicators.filter(i => i.frecuencia === 'Diaria').length,
    mensuales: indicators.filter(i => i.frecuencia === 'Mensual').length,
    otras: indicators.filter(i => !['Semanal', 'Diaria', 'Mensual'].includes(i.frecuencia)).length
  };
}

/**
 * Desglosa las variables primarias requeridas de un indicador a partir de su texto
 */
export interface IndicatorParsedVariable {
  key: string;
  label: string;
}

export function parseIndicatorVariables(indicator: ScicIndicator): IndicatorParsedVariable[] {
  const vars: IndicatorParsedVariable[] = [];
  const text = indicator.variables || '';

  // Detectar formato "KEY: Descripción. KEY2: Descripción2"
  const regex = /([A-Za-z0-9_]+)\s*:\s*([^.]+)(?:\.|$)/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const key = match[1].trim();
    const label = match[2].trim();
    if (key && !vars.some(v => v.key === key)) {
      vars.push({ key, label });
    }
  }

  if (vars.length > 0) return vars;

  // Si no se detectaron con regex de dos puntos, extraer tokens de la fórmula
  const formulaWords = indicator.formula.match(/[A-Za-z_][A-Za-z0-9_]*/g) || [];
  formulaWords.forEach(w => {
    if (!['Math', 'min', 'max', 'round'].includes(w) && !vars.some(v => v.key === w)) {
      vars.push({ key: w, label: `Variable ${w}` });
    }
  });

  if (vars.length > 0) return vars;

  // Fallback estándar
  return [
    { key: 'V1', label: 'Valor Numerador / Reportado' },
    { key: 'V2', label: 'Meta o Total de Referencia' }
  ];
}

export interface EnteTemplateControl {
  semanaEpidemiologica?: number | string;
  fechaReporte?: string;
  periodoDesde?: string;
  periodoHasta?: string;
  responsableEnte?: string;
  cedulaIdentidad?: string;
  correo?: string;
  regionLocalidad?: string;
}

export interface IndicatorDataTypeInfo {
  tipo: string;
  rango: string;
  esPorcentaje: boolean;
}

/**
 * Inferencia del tipo de dato esperado para una celda del indicador.
 * Se usa para mostrar una guía en la plantilla y validar la importación.
 */
export function inferIndicatorDataType(indicator: ScicIndicator): IndicatorDataTypeInfo {
  const text = `${indicator.nombre} ${indicator.formula} ${indicator.variables}`.toLowerCase();
  const formula = indicator.formula || '';

  const isPercentage =
    text.includes('%') ||
    text.includes('porcentaje') ||
    text.includes('tasa de') ||
    /\/\s*[^)]*\*\s*100/.test(formula);

  if (isPercentage) {
    return { tipo: 'Porcentaje', rango: '0 a 100', esPorcentaje: true };
  }

  if (text.includes('rating') || text.includes('puntos')) {
    return { tipo: 'Decimal', rango: 'Mayor o igual a 0', esPorcentaje: false };
  }

  if (text.includes('índice') || text.includes('indice') || text.includes('ratio')) {
    return { tipo: 'Decimal', rango: 'Mayor o igual a 0', esPorcentaje: false };
  }

  if (text.includes('horas') || text.includes('minutos') || text.includes('tiempo')) {
    return { tipo: 'Numérico', rango: 'Mayor o igual a 0', esPorcentaje: false };
  }

  return { tipo: 'Entero', rango: 'Mayor o igual a 0', esPorcentaje: false };
}

export type TemplateValidationKind = 'percentage' | 'integer' | 'decimal';

export interface EnteTemplateData {
  instructionRows: Array<[number, string]>;
  controlRows: Array<[string, string | number, string]>;
  indicatorHeaders: string[];
  indicatorRows: Array<Array<string | number>>;
  rowValidations: TemplateValidationKind[];
  ejes: string[];
  semana: number | string;
}

/**
 * Construye los datos de la plantilla oficial de un ente. Se reutiliza tanto
 * para el libro `.xlsx` como para el generador con validaciones de celda.
 */
export function buildEnteExcelTemplateData(
  ente: EnteInfo,
  indicators: ScicIndicator[],
  control: EnteTemplateControl = {},
  currentValues: Record<string, number | string> = {}
): EnteTemplateData {
  const ejes = Array.from(new Set(indicators.map(ind => ind.eje))).sort();
  const semana = control.semanaEpidemiologica ?? 36;
  const hoy = control.fechaReporte || new Date().toISOString().split('T')[0];

  const instructionRows: Array<[number, string]> = [
    [1, `Este libro corresponde al ente ${ente.nombre} (${ente.id}).`],
    [2, `Contiene ${indicators.length} indicadores oficiales del checklist del ente, organizados en la hoja Indicadores_Operativos.`],
    [3, `Eje(s) incluido(s): ${ejes.join(', ') || 'Sin eje definido'}. Solo debe cargar los indicadores de este ente.`],
    [4, 'Diligencie únicamente las columnas "Valor Logrado / Reportado", "Meta Semanal" y "Observaciones".'],
    [5, 'No modifique las columnas Código, Indicador, Eje, Frecuencia, Dimensión, Fórmula, Variables, Tipo de dato ni Rango válido.'],
    [6, 'No agregue, elimine ni reordene filas. No cambie los nombres de las hojas.'],
    [7, 'Para porcentajes escriba un número entre 0 y 100, sin el símbolo % (ejemplo: 98,5).'],
    [8, 'Para enteros escriba números sin decimales. Para el resto use números sin separadores de miles.'],
    [9, 'Si un indicador no aplica en la semana, deje la celda vacía; no elimine la fila.'],
    [10, 'Guarde el archivo como .xlsx o .csv y súbalo al módulo "Carga Masiva Excel / CSV".'],
    [11, 'Las celdas de valor y meta tienen validación de Excel. El sistema también valida al importar y no aplicará filas con errores.']
  ];

  const controlRows: Array<[string, string | number, string]> = [
    ['Ente Adscrito', ente.nombre, 'No modificar: corresponde a su ente.'],
    ['Código del Ente', ente.id, 'Identificador interno. No modificar.'],
    ['Siglas Institucionales', ente.siglas, 'Siglas oficiales del ente.'],
    ['Semana Epidemiológica', semana, 'Número entero de 1 a 53.'],
    ['Fecha de Reporte (AAAA-MM-DD)', hoy, 'Formato AAAA-MM-DD.'],
    ['Periodo Desde (AAAA-MM-DD)', control.periodoDesde || '', 'Fecha de inicio del corte.'],
    ['Periodo Hasta (AAAA-MM-DD)', control.periodoHasta || '', 'Fecha de cierre del corte.'],
    ['Responsable del Ente', control.responsableEnte || ente.director || '', 'Nombre y apellido del responsable de la carga.'],
    ['Cédula de Identidad', control.cedulaIdentidad || ente.cedula || '', 'Formato V-######## o E-########.'],
    ['Correo Electrónico', control.correo || ente.email || '', 'Correo institucional del responsable.'],
    ['Región / Localidad', control.regionLocalidad || ente.region || '', 'Sede operativa del reporte.'],
    ['Eje(s) Incluido(s)', ejes.join(', '), 'Ejes del checklist del ente.'],
    ['Total de Indicadores', indicators.length, 'Cantidad de filas esperadas en Indicadores_Operativos.']
  ];

  const indicatorHeaders = [
    'Código',
    'Indicador',
    'Eje',
    'Frecuencia',
    'Dimensión',
    'Fórmula',
    'Variables',
    'Tipo de dato',
    'Rango válido',
    'Valor Logrado / Reportado',
    'Meta Semanal',
    'Observaciones'
  ];

  const rowValidations: TemplateValidationKind[] = [];

  const indicatorRows = indicators.map(ind => {
    const dataType = inferIndicatorDataType(ind);
    const validation: TemplateValidationKind = dataType.esPorcentaje
      ? 'percentage'
      : dataType.tipo === 'Entero'
        ? 'integer'
        : 'decimal';

    rowValidations.push(validation);

    return [
      ind.codigo,
      ind.nombre,
      ind.eje,
      ind.frecuencia,
      ind.dimension,
      ind.formula,
      ind.variables,
      dataType.tipo,
      dataType.rango,
      currentValues[ind.codigo] ?? '',
      '',
      ''
    ];
  });

  return {
    instructionRows,
    controlRows,
    indicatorHeaders,
    indicatorRows,
    rowValidations,
    ejes,
    semana
  };
}

/**
 * Construye el libro oficial de plantilla para un ente, con el orden:
 * Instrucciones_Uso → Variables_Control → Indicadores_Operativos.
 */
export function buildEnteExcelTemplateWorkbook(
  ente: EnteInfo,
  indicators: ScicIndicator[],
  control: EnteTemplateControl = {},
  currentValues: Record<string, number | string> = {}
): XLSX.WorkBook {
  const data = buildEnteExcelTemplateData(ente, indicators, control, currentValues);
  const wb = XLSX.utils.book_new();

  const wsInstrucciones = XLSX.utils.aoa_to_sheet([
    ['Paso', 'Instrucción'],
    ...data.instructionRows
  ]);
  wsInstrucciones['!cols'] = [{ wch: 8 }, { wch: 105 }];
  XLSX.utils.book_append_sheet(wb, wsInstrucciones, 'Instrucciones_Uso');

  const wsControl = XLSX.utils.aoa_to_sheet([
    ['Parámetro', 'Valor', 'Instrucción'],
    ...data.controlRows
  ]);
  wsControl['!cols'] = [{ wch: 32 }, { wch: 48 }, { wch: 55 }];
  XLSX.utils.book_append_sheet(wb, wsControl, 'Variables_Control');

  const wsIndicadores = XLSX.utils.aoa_to_sheet([
    data.indicatorHeaders,
    ...data.indicatorRows
  ]);
  wsIndicadores['!cols'] = [
    { wch: 12 },
    { wch: 40 },
    { wch: 10 },
    { wch: 12 },
    { wch: 22 },
    { wch: 26 },
    { wch: 26 },
    { wch: 14 },
    { wch: 18 },
    { wch: 22 },
    { wch: 14 },
    { wch: 38 }
  ];
  wsIndicadores['!autofilter'] = {
    ref: `A1:L${Math.max(data.indicatorRows.length + 1, 2)}`
  };
  XLSX.utils.book_append_sheet(wb, wsIndicadores, 'Indicadores_Operativos');

  return wb;
}
