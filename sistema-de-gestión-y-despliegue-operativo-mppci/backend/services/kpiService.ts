import { db } from '../db/database';

export const REQUIRED_MACRO_KPIS = ['IEC', 'IRT', 'ICD', 'EE', 'IBS', 'TRMD', 'IAAE', 'IVI'] as const;
export const KPI_FORMULA_VERSION = 'KPI-V1';

export interface KpiSnapshot {
  values: Record<string, number>;
  sources: Record<string, string[]>;
  formulaVersion: string;
  captureCount: number;
}

export class KpiService {
  static computeMacroKpis(corteId: number): KpiSnapshot {
    const captures = db.prepare(`
      SELECT id FROM registros_captura WHERE corte_id = ? ORDER BY id ASC
    `).all(corteId) as Array<{ id: string }>;

    if (captures.length === 0) {
      throw new Error('El corte no tiene capturas registradas.');
    }

    const rows = db.prepare(`
      SELECT vi.codigo_indicador AS code, vi.valor_calculado AS value, rc.id AS captureId
      FROM valores_indicador vi
      JOIN registros_captura rc ON rc.id = vi.captura_id
      WHERE rc.corte_id = ?
      ORDER BY rc.id ASC, vi.codigo_indicador ASC
    `).all(corteId) as Array<{ code: string; value: number; captureId: string }>;

    const values: Record<string, number> = {};
    const sources: Record<string, string[]> = {};

    for (const code of REQUIRED_MACRO_KPIS) {
      const matches = rows.filter(row => row.code === code);
      if (matches.length === 0) {
        throw new Error(`El corte no contiene el macroindicador obligatorio ${code}.`);
      }

      const numericValues = matches
        .map(row => Number(row.value))
        .filter(value => Number.isFinite(value));

      if (numericValues.length === 0) {
        throw new Error(`El macroindicador ${code} no tiene un valor numérico válido.`);
      }

      // V1: promedio simple de los valores reportados para el código.
      // La definición metodológica versionada debe sustituir esta regla cuando
      // el negocio apruebe la fórmula oficial por tipo de ente.
      values[code] = numericValues.reduce((sum, value) => sum + value, 0) / numericValues.length;
      sources[code] = [...new Set(matches.map(row => row.captureId))];
    }

    return {
      values,
      sources,
      formulaVersion: KPI_FORMULA_VERSION,
      captureCount: captures.length
    };
  }

  static assertCorteComplete(corteId: number): KpiSnapshot {
    return this.computeMacroKpis(corteId);
  }

  static getSnapshot(corte: {
    id: number;
    kpi_snapshot_json?: string | null;
    kpi_formula_version?: string | null;
    capture_count?: number | null;
  }): KpiSnapshot {
    if (corte.kpi_snapshot_json) {
      const parsed = JSON.parse(corte.kpi_snapshot_json);
      return {
        values: parsed.values || {},
        sources: parsed.sources || {},
        formulaVersion: parsed.formulaVersion || corte.kpi_formula_version || KPI_FORMULA_VERSION,
        captureCount: Number(parsed.captureCount ?? corte.capture_count ?? 0)
      };
    }

    return this.computeMacroKpis(corte.id);
  }

  static getActiveDefinitions(): Array<{
    code: string;
    name: string;
    formula_version: string;
  }> {
    return db.prepare(`
      SELECT code, name, formula_version
      FROM kpi_definitions
      WHERE active = 1 AND required = 1
      ORDER BY code ASC
    `).all() as Array<{ code: string; name: string; formula_version: string }>;
  }
}
