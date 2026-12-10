import type { ScicIndicator } from '../data/scicIndicators';

export type Eje1SubTabId =
  | '1A_IMPRESOS'
  | '1B_RADIOS'
  | '1C_AUDIOVISUALES'
  | '1D_DIGITALES'
  | '1E_REDES'
  | '1F_COMPUESTOS';

export const EJE1_SUBTAB_ORDER: Eje1SubTabId[] = [
  '1A_IMPRESOS',
  '1B_RADIOS',
  '1C_AUDIOVISUALES',
  '1D_DIGITALES',
  '1E_REDES',
  '1F_COMPUESTOS'
];

/**
 * Agrupa los indicadores del checklist de un ente por subsección del Eje 1.
 * Un indicador se cuenta una sola vez, según el prefijo de su código.
 */
export function countEje1IndicatorsBySubTab(
  indicators: ScicIndicator[]
): Record<Eje1SubTabId, number> {
  const countByPrefix = (prefixes: string[]) =>
    indicators.filter(indicator =>
      prefixes.some(prefix => indicator.codigo.toUpperCase().startsWith(prefix))
    ).length;

  return {
    '1A_IMPRESOS': countByPrefix(['IMP-']),
    '1B_RADIOS': countByPrefix(['RAD-']),
    '1C_AUDIOVISUALES': countByPrefix(['TV-']),
    '1D_DIGITALES': countByPrefix(['WEB-', 'STR-', 'DIG-']),
    '1E_REDES': countByPrefix(['RED-']),
    '1F_COMPUESTOS': countByPrefix(['CMP-', 'COMP-', 'IDMG'])
  };
}

/**
 * Devuelve la primera subsección con indicadores activos, respetando el orden
 * visual de las pestañas. Devuelve null si el checklist está vacío.
 */
export function firstEnabledEje1SubTab(
  counts: Record<Eje1SubTabId, number>
): Eje1SubTabId | null {
  return EJE1_SUBTAB_ORDER.find(id => counts[id] > 0) || null;
}
