import crypto from 'node:crypto';
import { db, withTransaction } from '../db/database';
import { AuditService } from './auditService';
import {
  getDaysInMonth,
  getIsoRangeForEpiWeek,
  getWeeksOfMonth
} from './periodCalendarService';
import {
  aggregateMonthlyValues,
  describeMonthlyMethod,
  findScicIndicator,
  getExpectedScicIndicators,
  getMonthlyAggregationMethod,
  MonthlyAggregationMethod
} from '../../src/utils/monthlyAggregation';
import type { ScicIndicator } from '../../src/data/scicIndicators';

export const MONTHLY_FORMULA_VERSION = 'CONS-MENSUAL-V1';

export interface ConsolidationSample {
  fuente: 'SEMANAL' | 'DIARIA' | 'MENSUAL_DIRECTA';
  capturaId: string;
  fechaReferencia: string | null;
  semana?: number | null;
  ano?: number | null;
  valor: number;
  hash: string;
}

export interface ConsolidationItem {
  codigo: string;
  nombre: string;
  frecuencia: string;
  metodo: MonthlyAggregationMethod;
  metodoDescripcion: string;
  formulaOficial: string | null;
  valorConsolidado: number | null;
  fuenteTipo: 'SEMANAL' | 'DIARIA' | 'MENSUAL_DIRECTA';
  cantidadMuestras: number;
  muestras: ConsolidationSample[];
  advertencia?: string | null;
}

export interface ConsolidationWarning {
  codigo: string;
  tipo:
    | 'SEMANA_FALTANTE'
    | 'SEMANA_NO_APROBADA'
    | 'DIAS_SIN_CAPTURA'
    | 'MENSUAL_DIRECTA_FALTANTE'
    | 'MENSUAL_DIRECTA_NO_APROBADA'
    | 'INDICADOR_SIN_DATOS';
  severidad: 'ALTA' | 'MEDIA' | 'INFO';
  mensaje: string;
  semana?: number;
  ano?: number;
  viernes?: string;
  diasFaltantes?: number;
  codigoIndicador?: string;
}

export interface ConsolidationSourceRecord {
  tipoFuente: 'SEMANAL' | 'DIARIA' | 'MENSUAL_DIRECTA';
  capturaId: string;
  enteId: string;
  fechaReferencia: string | null;
  semana: number | null;
  ano: number | null;
  estadoCaptura: string;
  hashCaptura: string;
}

export interface MonthlyConsolidationResult {
  enteId: string;
  ano: number;
  mes: number;
  formulaVersion: string;
  estado: 'COMPLETO' | 'COMPLETO_CON_ADVERTENCIAS' | 'INCOMPLETO' | 'SIN_DATOS';
  generadoAt: string;
  semanas: Array<{ semana: number; ano: number; viernes: string; periodoDesde: string; periodoHasta: string }>;
  items: ConsolidationItem[];
  advertencias: ConsolidationWarning[];
  fuentes: ConsolidationSourceRecord[];
  fuentesHash: string;
  hashSha256: string;
}

interface IndicatorValuesRow {
  codigo_indicador: string;
  valor_calculado: number;
}

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function mapItemForResponse(item: ConsolidationItem): ConsolidationItem {
  return { ...item };
}

export class MonthlyConsolidationService {
  static buildPreview(enteId: string, ano: number, mes: number): MonthlyConsolidationResult {
    if (!Number.isInteger(ano) || ano < 2026) {
      throw new Error('El año debe ser un entero mayor o igual a 2026.');
    }
    if (!Number.isInteger(mes) || mes < 1 || mes > 12) {
      throw new Error('El mes debe ser un entero entre 1 y 12.');
    }

    const mm = String(mes).padStart(2, '0');
    const monthStart = `${ano}-${mm}-01`;
    const monthEnd = `${ano}-${mm}-${String(getDaysInMonth(ano, mes)).padStart(2, '0')}`;
    const monthRef = `${ano}-${mm}`;
    const weeks = getWeeksOfMonth(ano, mes);
    const expectedIndicators = getExpectedScicIndicators(enteId);

    const warnings: ConsolidationWarning[] = [];
    const sources: ConsolidationSourceRecord[] = [];

    const weeklySamplesByCode = new Map<string, ConsolidationSample[]>();
    const dailySamplesByCode = new Map<string, ConsolidationSample[]>();
    const directSamplesByCode = new Map<string, ConsolidationSample[]>();

    const pushSample = (
      map: Map<string, ConsolidationSample[]>,
      code: string,
      sample: ConsolidationSample
    ) => {
      const list = map.get(code) || [];
      list.push(sample);
      map.set(code, list);
    };

    const loadValues = (rows: IndicatorValuesRow[]) => rows;

    // 1. Fuentes semanales aprobadas del mes.
    const hasWeeklyExpected = expectedIndicators.some(ind => ind.frecuencia === 'Semanal');
    for (const week of weeks) {
      const capture = db.prepare(`
        SELECT rc.id, rc.estado, rc.audit_hash
        FROM registros_captura rc
        JOIN cortes_semanales cs ON cs.id = rc.corte_id
        WHERE rc.ente_id = ? AND cs.ano = ? AND cs.semana = ?
      `).get(enteId, week.ano, week.semana) as
        | { id: string; estado: string; audit_hash: string }
        | undefined;

      if (!capture) {
        warnings.push({
          codigo: 'SEMANA_FALTANTE',
          tipo: 'SEMANA_FALTANTE',
          severidad: hasWeeklyExpected ? 'ALTA' : 'MEDIA',
          mensaje: `No existe captura semanal para el ente ${enteId} en la semana ${week.semana}/${week.ano} (viernes ${week.viernes}).`,
          semana: week.semana,
          ano: week.ano,
          viernes: week.viernes
        });
        continue;
      }

      if (capture.estado !== 'APROBADO') {
        warnings.push({
          codigo: 'SEMANA_NO_APROBADA',
          tipo: 'SEMANA_NO_APROBADA',
          severidad: hasWeeklyExpected ? 'ALTA' : 'MEDIA',
          mensaje: `La captura semanal de la semana ${week.semana}/${week.ano} está en estado ${capture.estado} y no fue aprobada por el coordinador.`,
          semana: week.semana,
          ano: week.ano,
          viernes: week.viernes
        });
        continue;
      }

      sources.push({
        tipoFuente: 'SEMANAL',
        capturaId: capture.id,
        enteId,
        fechaReferencia: week.viernes,
        semana: week.semana,
        ano: week.ano,
        estadoCaptura: capture.estado,
        hashCaptura: capture.audit_hash
      });

      const rows = db.prepare(`
        SELECT codigo_indicador, valor_calculado
        FROM valores_indicador
        WHERE captura_id = ?
        ORDER BY codigo_indicador ASC
      `).all(capture.id) as unknown as IndicatorValuesRow[];

      for (const row of loadValues(rows)) {
        pushSample(weeklySamplesByCode, row.codigo_indicador, {
          fuente: 'SEMANAL',
          capturaId: capture.id,
          fechaReferencia: week.viernes,
          semana: week.semana,
          ano: week.ano,
          valor: Number(row.valor_calculado),
          hash: capture.audit_hash
        });
      }
    }

    // 2. Fuentes diarias aprobadas del mes.
    const dailyCaptures = db.prepare(`
      SELECT id, fecha_referencia, audit_hash
      FROM registros_captura_periodica
      WHERE ente_id = ? AND tipo_periodo = 'DIARIA' AND estado = 'APROBADO'
        AND fecha_referencia >= ? AND fecha_referencia <= ?
      ORDER BY fecha_referencia ASC
    `).all(enteId, monthStart, monthEnd) as Array<{
      id: string;
      fecha_referencia: string;
      audit_hash: string;
    }>;

    const approvedDates = new Set<string>();
    for (const capture of dailyCaptures) {
      approvedDates.add(capture.fecha_referencia);
      sources.push({
        tipoFuente: 'DIARIA',
        capturaId: capture.id,
        enteId,
        fechaReferencia: capture.fecha_referencia,
        semana: null,
        ano,
        estadoCaptura: 'APROBADO',
        hashCaptura: capture.audit_hash
      });

      const rows = db.prepare(`
        SELECT codigo_indicador, valor_calculado
        FROM valores_indicador_periodica
        WHERE captura_id = ?
        ORDER BY codigo_indicador ASC
      `).all(capture.id) as unknown as IndicatorValuesRow[];

      for (const row of loadValues(rows)) {
        pushSample(dailySamplesByCode, row.codigo_indicador, {
          fuente: 'DIARIA',
          capturaId: capture.id,
          fechaReferencia: capture.fecha_referencia,
          semana: null,
          ano,
          valor: Number(row.valor_calculado),
          hash: capture.audit_hash
        });
      }
    }

    const totalDays = getDaysInMonth(ano, mes);
    const diasSinCaptura = totalDays - approvedDates.size;
    const hasDailyExpected = expectedIndicators.some(ind => ind.frecuencia === 'Diaria');
    if (diasSinCaptura > 0 && hasDailyExpected) {
      warnings.push({
        codigo: 'DIAS_SIN_CAPTURA',
        tipo: 'DIAS_SIN_CAPTURA',
        severidad: 'MEDIA',
        mensaje: `El mes tiene ${diasSinCaptura} día(s) sin captura diaria aprobada (${approvedDates.size}/${totalDays} días aprobados).`,
        diasFaltantes: diasSinCaptura
      });
    }

    // 3. Fuente mensual directa aprobada.
    const directCapture = db.prepare(`
      SELECT id, estado, audit_hash
      FROM registros_captura_periodica
      WHERE ente_id = ? AND tipo_periodo = 'MENSUAL_DIRECTA' AND fecha_referencia = ?
    `).get(enteId, monthRef) as
      | { id: string; estado: string; audit_hash: string }
      | undefined;

    const hasMonthlyExpected = expectedIndicators.some(ind => ind.frecuencia === 'Mensual');

    if (directCapture && directCapture.estado === 'APROBADO') {
      sources.push({
        tipoFuente: 'MENSUAL_DIRECTA',
        capturaId: directCapture.id,
        enteId,
        fechaReferencia: monthRef,
        semana: null,
        ano,
        estadoCaptura: directCapture.estado,
        hashCaptura: directCapture.audit_hash
      });

      const rows = db.prepare(`
        SELECT codigo_indicador, valor_calculado
        FROM valores_indicador_periodica
        WHERE captura_id = ?
        ORDER BY codigo_indicador ASC
      `).all(directCapture.id) as unknown as IndicatorValuesRow[];

      for (const row of loadValues(rows)) {
        pushSample(directSamplesByCode, row.codigo_indicador, {
          fuente: 'MENSUAL_DIRECTA',
          capturaId: directCapture.id,
          fechaReferencia: monthRef,
          semana: null,
          ano,
          valor: Number(row.valor_calculado),
          hash: directCapture.audit_hash
        });
      }
    } else if (directCapture) {
      warnings.push({
        codigo: 'MENSUAL_DIRECTA_NO_APROBADA',
        tipo: 'MENSUAL_DIRECTA_NO_APROBADA',
        severidad: hasMonthlyExpected ? 'ALTA' : 'MEDIA',
        mensaje: `La captura mensual directa de ${monthRef} está en estado ${directCapture.estado} y no fue aprobada por el coordinador.`
      });
    } else if (hasMonthlyExpected) {
      warnings.push({
        codigo: 'MENSUAL_DIRECTA_FALTANTE',
        tipo: 'MENSUAL_DIRECTA_FALTANTE',
        severidad: 'ALTA',
        mensaje: `No existe captura mensual directa para el ente ${enteId} en el mes ${monthRef}.`
      });
    }

    // 4. Consolidado por indicador (esperados del catálogo + códigos hallados).
    const codes = new Set<string>();
    expectedIndicators.forEach(ind => codes.add(ind.codigo));
    [
      ...weeklySamplesByCode.keys(),
      ...dailySamplesByCode.keys(),
      ...directSamplesByCode.keys()
    ].forEach(code => codes.add(code));

    const items: ConsolidationItem[] = [];

    for (const code of Array.from(codes).sort()) {
      const indicator: ScicIndicator | undefined = findScicIndicator(code);
      const expected = expectedIndicators.find(ind => ind.codigo.toUpperCase() === code.toUpperCase());
      const frecuencia = expected?.frecuencia || indicator?.frecuencia || 'Semanal';

      let fuenteTipo: 'SEMANAL' | 'DIARIA' | 'MENSUAL_DIRECTA';
      if (frecuencia === 'Mensual') fuenteTipo = 'MENSUAL_DIRECTA';
      else if (frecuencia === 'Diaria') fuenteTipo = 'DIARIA';
      else fuenteTipo = 'SEMANAL';

      let samples: ConsolidationSample[] = [];
      if (fuenteTipo === 'MENSUAL_DIRECTA') {
        samples = directSamplesByCode.get(code) || [];
      } else if (fuenteTipo === 'DIARIA') {
        samples = dailySamplesByCode.get(code) || [];
      } else {
        samples = weeklySamplesByCode.get(code) || [];
        // Códigos no catalogados con fuente directa o diaria disponible.
        if (!indicator && samples.length === 0) {
          const direct = directSamplesByCode.get(code);
          const daily = dailySamplesByCode.get(code);
          if (direct && direct.length > 0) {
            samples = direct;
            fuenteTipo = 'MENSUAL_DIRECTA';
          } else if (daily && daily.length > 0) {
            samples = daily;
            fuenteTipo = 'DIARIA';
          }
        }
      }

      let metodo: MonthlyAggregationMethod =
        fuenteTipo === 'MENSUAL_DIRECTA'
          ? 'DIRECTO'
          : getMonthlyAggregationMethod(code, indicator);

      if (metodo === 'DIRECTO' && fuenteTipo !== 'MENSUAL_DIRECTA') {
        metodo = 'PROMEDIO';
      }

      const valorConsolidado = aggregateMonthlyValues(
        metodo,
        samples.map(sample => sample.valor)
      );

      if (samples.length === 0) {
        warnings.push({
          codigo: 'INDICADOR_SIN_DATOS',
          tipo: 'INDICADOR_SIN_DATOS',
          severidad: 'MEDIA',
          mensaje: `El indicador ${code} no tiene valores aprobados para consolidar en ${monthRef} (fuente esperada: ${fuenteTipo}).`,
          codigoIndicador: code
        });
      }

      items.push({
        codigo: code,
        nombre: indicator?.nombre || code,
        frecuencia,
        metodo,
        metodoDescripcion: describeMonthlyMethod(metodo),
        formulaOficial: indicator?.formula || null,
        valorConsolidado,
        fuenteTipo,
        cantidadMuestras: samples.length,
        muestras: samples.map(sample => ({ ...sample })),
        advertencia:
          samples.length === 0
            ? `Sin datos aprobados en ${monthRef}`
            : null
      });
    }

    // 5. Estado global y hashes deterministas.
    const hasCritical = warnings.some(w => w.severidad === 'ALTA');
    let estado: MonthlyConsolidationResult['estado'];
    if (sources.length === 0) {
      estado = 'SIN_DATOS';
    } else if (hasCritical) {
      estado = 'INCOMPLETO';
    } else if (warnings.length > 0) {
      estado = 'COMPLETO_CON_ADVERTENCIAS';
    } else {
      estado = 'COMPLETO';
    }

    const sortedSources = [...sources].sort((a, b) =>
      `${a.tipoFuente}|${a.capturaId}`.localeCompare(`${b.tipoFuente}|${b.capturaId}`)
    );
    const fuentesHash = sha256(
      sortedSources
        .map(source => `${source.tipoFuente}:${source.capturaId}:${source.hashCaptura}`)
        .join('|')
    );

    const baseResult: Omit<MonthlyConsolidationResult, 'hashSha256'> = {
      enteId,
      ano,
      mes,
      formulaVersion: MONTHLY_FORMULA_VERSION,
      estado,
      generadoAt: new Date().toISOString(),
      semanas: weeks.map(week => ({
        semana: week.semana,
        ano: week.ano,
        viernes: week.viernes,
        periodoDesde: week.periodoDesde,
        periodoHasta: week.periodoHasta
      })),
      items: items.map(mapItemForResponse),
      advertencias: warnings,
      fuentes: sortedSources,
      fuentesHash
    };

    const hashSha256 = sha256(JSON.stringify(baseResult));
    return { ...baseResult, hashSha256 };
  }

  static getStored(enteId: string, ano: number, mes: number): any | null {
    const row = db.prepare(`
      SELECT * FROM consolidados_mensuales
      WHERE ente_id = ? AND ano = ? AND mes = ?
    `).get(enteId, ano, mes) as any;

    if (!row) return null;

    const fuentes = db.prepare(`
      SELECT tipo_fuente, captura_id, ente_id, fecha_referencia, semana, ano,
             estado_captura, hash_captura
      FROM consolidado_fuentes
      WHERE consolidado_id = ?
      ORDER BY id ASC
    `).all(row.id) as any[];

    return {
      id: row.id,
      enteId: row.ente_id,
      ano: row.ano,
      mes: row.mes,
      estadoRegistro: row.estado,
      formulaVersion: row.formula_version,
      payload: JSON.parse(row.payload_json),
      advertencias: JSON.parse(row.advertencias_json),
      semanas: JSON.parse(row.semanas_fuente_json),
      fuentesHash: row.fuentes_hash,
      hashSha256: row.hash_sha256,
      generadoPor: row.generado_por,
      generadoAt: row.generado_at,
      aprobadoPor: row.aprobado_por,
      aprobadoAt: row.aprobado_at,
      version: row.version,
      fuentes: fuentes.map(f => ({
        tipoFuente: f.tipo_fuente,
        capturaId: f.captura_id,
        enteId: f.ente_id,
        fechaReferencia: f.fecha_referencia,
        semana: f.semana,
        ano: f.ano,
        estadoCaptura: f.estado_captura,
        hashCaptura: f.hash_captura
      }))
    };
  }

  static getView(enteId: string, ano: number, mes: number) {
    const stored = this.getStored(enteId, ano, mes);
    if (stored) {
      return {
        persistido: true,
        consolidadoId: stored.id,
        estadoRegistro: stored.estadoRegistro,
        generadoPor: stored.generadoPor,
        generadoAt: stored.generadoAt,
        aprobadoPor: stored.aprobadoPor,
        aprobadoAt: stored.aprobadoAt,
        hashSha256: stored.hashSha256,
        ...stored.payload
      };
    }

    return {
      persistido: false,
      estadoRegistro: null,
      ...this.buildPreview(enteId, ano, mes)
    };
  }

  static generate(params: {
    enteId: string;
    ano: number;
    mes: number;
    actorId: string;
    actorRole?: string;
    sessionId?: string;
  }): { success: boolean; message: string; consolidado?: any } {
    const { enteId, ano, mes, actorId } = params;
    const preview = this.buildPreview(enteId, ano, mes);

    const existing = this.getStored(enteId, ano, mes);
    if (existing?.estadoRegistro === 'APROBADO') {
      return {
        success: false,
        message: 'El consolidado mensual aprobado es inmutable y no puede regenerarse.'
      };
    }

    const consolidadoId = `CONS-${ano}-${String(mes).padStart(2, '0')}-${enteId}`;
    const now = new Date().toISOString();
    const payloadWithoutHash = {
      enteId: preview.enteId,
      ano: preview.ano,
      mes: preview.mes,
      formulaVersion: preview.formulaVersion,
      estado: preview.estado,
      generadoAt: preview.generadoAt,
      semanas: preview.semanas,
      items: preview.items,
      advertencias: preview.advertencias,
      fuentes: preview.fuentes,
      fuentesHash: preview.fuentesHash
    };
    const payloadJson = JSON.stringify(payloadWithoutHash);

    withTransaction(() => {
      db.prepare(`
        INSERT INTO consolidados_mensuales (
          id, ente_id, ano, mes, estado, formula_version, payload_json,
          advertencias_json, semanas_fuente_json, fuentes_hash, hash_sha256,
          generado_por, generado_at, version, created_at, updated_at
        ) VALUES (?, ?, ?, ?, 'GENERADO', ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
        ON CONFLICT(ente_id, ano, mes) DO UPDATE SET
          id = excluded.id,
          estado = 'GENERADO',
          formula_version = excluded.formula_version,
          payload_json = excluded.payload_json,
          advertencias_json = excluded.advertencias_json,
          semanas_fuente_json = excluded.semanas_fuente_json,
          fuentes_hash = excluded.fuentes_hash,
          hash_sha256 = excluded.hash_sha256,
          generado_por = excluded.generado_por,
          generado_at = excluded.generado_at,
          aprobado_por = NULL,
          aprobado_at = NULL,
          version = consolidados_mensuales.version + 1,
          updated_at = excluded.updated_at
      `).run(
        consolidadoId,
        enteId,
        ano,
        mes,
        preview.formulaVersion,
        payloadJson,
        JSON.stringify(preview.advertencias),
        JSON.stringify(preview.semanas),
        preview.fuentesHash,
        preview.hashSha256,
        actorId,
        now,
        now,
        now
      );

      db.prepare('DELETE FROM consolidado_fuentes WHERE consolidado_id = ?').run(consolidadoId);
      const insertSource = db.prepare(`
        INSERT INTO consolidado_fuentes (
          consolidado_id, tipo_fuente, captura_id, ente_id, fecha_referencia,
          semana, ano, estado_captura, hash_captura, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const source of preview.fuentes) {
        insertSource.run(
          consolidadoId,
          source.tipoFuente,
          source.capturaId,
          source.enteId,
          source.fechaReferencia,
          source.semana,
          source.ano,
          source.estadoCaptura,
          source.hashCaptura,
          now
        );
      }

      AuditService.logEvent({
        eventType: 'CONSOLIDADO_MENSUAL_GENERADO',
        actorId,
        actorRole: params.actorRole,
        sessionId: params.sessionId,
        entityType: 'consolidado_mensual',
        entityId: consolidadoId,
        result: 'SUCCESS',
        details: {
          enteId,
          ano,
          mes,
          estado: preview.estado,
          fuentes: preview.fuentes.length,
          advertencias: preview.advertencias.length,
          hashSha256: preview.hashSha256
        }
      });
    });

    return {
      success: true,
      message: `Consolidado mensual ${consolidadoId} generado en estado ${preview.estado}.`,
      consolidado: this.getView(enteId, ano, mes)
    };
  }

  static approve(params: {
    enteId: string;
    ano: number;
    mes: number;
    actorId: string;
    actorRole?: string;
    sessionId?: string;
  }): { success: boolean; message: string; consolidado?: any } {
    const { enteId, ano, mes, actorId } = params;
    const existing = this.getStored(enteId, ano, mes);
    if (!existing) {
      return {
        success: false,
        message: 'Debe generar el consolidado mensual antes de aprobarlo.'
      };
    }
    if (existing.estadoRegistro === 'APROBADO') {
      return { success: false, message: 'El consolidado mensual ya fue aprobado y es inmutable.' };
    }

    const now = new Date().toISOString();
    withTransaction(() => {
      db.prepare(`
        UPDATE consolidados_mensuales
        SET estado = 'APROBADO', aprobado_por = ?, aprobado_at = ?,
            version = version + 1, updated_at = ?
        WHERE ente_id = ? AND ano = ? AND mes = ?
      `).run(actorId, now, now, enteId, ano, mes);

      AuditService.logEvent({
        eventType: 'CONSOLIDADO_MENSUAL_APROBADO',
        actorId,
        actorRole: params.actorRole,
        sessionId: params.sessionId,
        entityType: 'consolidado_mensual',
        entityId: existing.id,
        result: 'SUCCESS',
        details: { enteId, ano, mes, hashSha256: existing.hashSha256 }
      });
    });

    return {
      success: true,
      message: `Consolidado mensual ${existing.id} aprobado como lectura oficial inmutable.`,
      consolidado: this.getView(enteId, ano, mes)
    };
  }

  /**
   * Resumen semanal de valores diarios aprobados para mostrar en el formulario
   * del viernes. No modifica las capturas diarias.
   */
  static buildWeeklyDailySummary(enteId: string, semana: number, ano: number) {
    const range = getIsoRangeForEpiWeek(semana, ano);
    const dailyCaptures = db.prepare(`
      SELECT id, fecha_referencia, audit_hash
      FROM registros_captura_periodica
      WHERE ente_id = ? AND tipo_periodo = 'DIARIA' AND estado = 'APROBADO'
        AND fecha_referencia >= ? AND fecha_referencia <= ?
      ORDER BY fecha_referencia ASC
    `).all(enteId, range.periodoDesde, range.periodoHasta) as Array<{
      id: string;
      fecha_referencia: string;
      audit_hash: string;
    }>;

    const samplesByCode = new Map<string, ConsolidationSample[]>();
    for (const capture of dailyCaptures) {
      const rows = db.prepare(`
        SELECT codigo_indicador, valor_calculado
        FROM valores_indicador_periodica
        WHERE captura_id = ?
        ORDER BY codigo_indicador ASC
      `).all(capture.id) as unknown as IndicatorValuesRow[];

      for (const row of rows) {
        const list = samplesByCode.get(row.codigo_indicador) || [];
        list.push({
          fuente: 'DIARIA',
          capturaId: capture.id,
          fechaReferencia: capture.fecha_referencia,
          semana,
          ano,
          valor: Number(row.valor_calculado),
          hash: capture.audit_hash
        });
        samplesByCode.set(row.codigo_indicador, list);
      }
    }

    const indicadores = Array.from(samplesByCode.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([codigo, samples]) => {
        const indicator = findScicIndicator(codigo);
        const metodo = getMonthlyAggregationMethod(codigo, indicator);
        return {
          codigo,
          nombre: indicator?.nombre || codigo,
          metodo,
          metodoDescripcion: describeMonthlyMethod(metodo),
          valorResumen: aggregateMonthlyValues(metodo, samples.map(s => s.valor)),
          muestras: samples
        };
      });

    const fechasAprobadas = new Set(dailyCaptures.map(c => c.fecha_referencia));
    const faltantes: string[] = [];
    for (let offset = 0; offset < 7; offset += 1) {
      const dayIso = new Date(
        new Date(`${range.periodoDesde}T12:00:00Z`).getTime() + offset * 86400000
      )
        .toISOString()
        .slice(0, 10);
      if (!fechasAprobadas.has(dayIso)) faltantes.push(dayIso);
    }

    return {
      enteId,
      semana,
      ano,
      periodoDesde: range.periodoDesde,
      periodoHasta: range.periodoHasta,
      viernesReferencia: range.viernesReferencia,
      diasConCapturaAprobada: fechasAprobadas.size,
      diasEsperados: 7,
      diasFaltantes: faltantes,
      indicadores,
      advertencias: faltantes.length > 0
        ? [`${faltantes.length} día(s) de la semana no tienen captura diaria aprobada.`]
        : []
    };
  }
}
