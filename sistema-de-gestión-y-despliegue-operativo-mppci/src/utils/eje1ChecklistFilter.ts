/**
 * Filtro de indicadores del Eje 1 por el checklist activo de un ente.
 *
 * Regla de negocio: en la captura del instrumento oficial del Eje 1 solo deben
 * mostrarse los indicadores que el ente tenga activados en su checklist.
 * Si no hay checklist (ente no resuelto o sin personalización), no se filtra.
 */

export type Eje1CodeFilter = ReadonlySet<string> | null;

/** Normaliza un código oficial (p. ej. " rad-001 " → "RAD-001"). */
export function normalizeEje1Code(codigo: string | undefined | null): string {
  return (codigo || '').trim().toUpperCase();
}

/**
 * Construye el conjunto de códigos habilitados a partir de los indicadores
 * del checklist. Devuelve `null` cuando no hay checklist, para conservar el
 * comportamiento de mostrar el instrumento completo.
 */
export function buildEje1CodeFilter(
  indicators: Array<{ codigo?: string }> | null | undefined
): Eje1CodeFilter {
  if (!indicators || indicators.length === 0) return null;

  const codes = new Set<string>();
  indicators.forEach(indicator => {
    const code = normalizeEje1Code(indicator?.codigo);
    if (code) codes.add(code);
  });

  return codes.size > 0 ? codes : null;
}

/**
 * Indica si un código debe mostrarse.
 * - Sin filtro (`null`): se muestra todo.
 * - Filas sin código (desgloses temáticos): se muestran siempre.
 */
export function isEje1CodeEnabled(
  filter: Eje1CodeFilter | undefined,
  codigo?: string | null
): boolean {
  if (!filter) return true;
  const code = normalizeEje1Code(codigo);
  if (!code) return true;
  return filter.has(code);
}

/** Cuenta cuántas filas con código quedarían visibles con el filtro. */
export function countVisibleEje1Rows<T extends { codigo?: string }>(
  filter: Eje1CodeFilter | undefined,
  rows: T[]
): number {
  return rows.filter(row => isEje1CodeEnabled(filter, row.codigo)).length;
}
