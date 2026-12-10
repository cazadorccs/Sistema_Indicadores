import type { MacroIndicadorCLevel } from '../types';

/**
 * Vistas del tablero de la Máxima Autoridad.
 *
 * - RESUMEN: lectura breve para decidir a primera vista.
 * - MAPA: reutiliza el mapa operativo ya existente.
 * - AREAS: acceso jerárquico a los tableros especializados.
 */
export type MinisterView = 'RESUMEN' | 'MAPA' | 'AREAS' | 'CICLO';

export const MINISTER_VIEWS: ReadonlyArray<{
  id: MinisterView;
  label: string;
  description: string;
}> = [
  {
    id: 'RESUMEN',
    label: 'Resumen',
    description: 'Estado del corte, señales prioritarias y contingencias.'
  },
  {
    id: 'MAPA',
    label: 'Mapa',
    description: 'Cobertura territorial y despliegue operativo.'
  },
  {
    id: 'AREAS',
    label: 'Áreas',
    description: 'Acceso a Ciberdefensa, NOC, Digital y Medios.'
  },
  {
    id: 'CICLO',
    label: 'Ciclo',
    description: 'Ciclo de vida del corte: captura, cierre, refrendo, auditoría, archivo.'
  }
];

/**
 * Selecciona un máximo de `limit` macroindicadores para la vista breve.
 *
 * Prioridad:
 * 1. Indicadores fuera de meta (semáforo distinto de VERDE).
 * 2. El KPI maestro IEC.
 * 3. El resto, conservando el orden recibido del backend.
 *
 * No duplica indicadores y tolera datos nulos o incompletos.
 */
export function selectPriorityMacroIndicators(
  macroIndicadores: MacroIndicadorCLevel[] | null | undefined,
  limit = 4
): MacroIndicadorCLevel[] {
  const items = Array.isArray(macroIndicadores) ? macroIndicadores : [];
  const max = Math.max(0, Math.floor(limit));
  if (max === 0) return [];

  const selected: MacroIndicadorCLevel[] = [];
  const seen = new Set<string>();

  const push = (item: MacroIndicadorCLevel | undefined) => {
    if (!item || selected.length >= max) return;
    const key = item.id || `${item.codigo}-${item.nombre}`;
    if (seen.has(key)) return;
    seen.add(key);
    selected.push(item);
  };

  items.filter(item => item.semaforo !== 'VERDE').forEach(push);
  items.filter(item => item.codigo === 'IEC').forEach(push);
  items.forEach(push);

  return selected;
}

export function describeSemaforo(semaforo: MacroIndicadorCLevel['semaforo']): string {
  if (semaforo === 'VERDE') return 'En meta';
  if (semaforo === 'AMARILLO') return 'Vigilar';
  return 'Requiere atención';
}
