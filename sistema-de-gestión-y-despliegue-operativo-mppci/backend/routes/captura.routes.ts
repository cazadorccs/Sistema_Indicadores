import { Router } from 'express';
import crypto from 'node:crypto';
import { SqliteStore } from '../db/sqliteStore';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { EnteRoleService } from '../services/enteRoleService';
import {
  PeriodCalendarService,
  getEpiWeekForIsoDate,
  getIsoRangeForEpiWeek
} from '../services/periodCalendarService';
import { MonthlyConsolidationService } from '../services/monthlyConsolidationService';

export const capturaRouter = Router();

const GLOBAL_WORKFLOW_READERS = new Set([
  'SUPER_ADMIN',
  'MINISTRO',
  'VICEMINISTRO',
  'DIRECTOR_GENERAL',
  'AUDITOR_CONTRALOR'
]);

type AnyCapture =
  | { tipo: 'SEMANAL'; captura: ReturnType<typeof SqliteStore.getCapturaById> }
  | { tipo: 'PERIODICA'; captura: ReturnType<typeof SqliteStore.getCapturaPeriodicaById> };

function findAnyCaptureById(capturaId: string): AnyCapture | null {
  const periodic = SqliteStore.getCapturaPeriodicaById(capturaId);
  if (periodic) return { tipo: 'PERIODICA', captura: periodic };
  const weekly = SqliteStore.getCapturaById(capturaId);
  if (weekly) return { tipo: 'SEMANAL', captura: weekly };
  return null;
}

function errorStatusForDecision(message: string): number {
  if (message.includes('Separación de funciones')) return 403;
  if (message.includes('motivo de la observación')) return 400;
  return 409;
}

function requireWindow(
  tipo: 'DIARIA' | 'SEMANAL' | 'MENSUAL_DIRECTA',
  fechaReferencia: string | undefined,
  res: any
): boolean {
  const validation = PeriodCalendarService.validateWindow(tipo, { fechaReferencia });
  if (!validation.allowed) {
    res.status(403).json({
      success: false,
      error: validation.message,
      code: validation.code
    });
    return false;
  }
  return true;
}

/**
 * Calendario institucional de ventanas de captura (diaria, semanal y mensual directa).
 */
capturaRouter.get('/captura/calendario', (_req: AuthenticatedRequest, res) => {
  return res.json({
    success: true,
    calendario: PeriodCalendarService.getCalendarSnapshot()
  });
});

/**
 * Resumen semanal de valores diarios aprobados para el formulario del viernes.
 */
capturaRouter.get('/captura/resumen-semanal', (req: AuthenticatedRequest, res) => {
  try {
    const usuarioId = req.user?.sub;
    if (!usuarioId) {
      return res.status(401).json({ success: false, error: 'Sesión no válida.' });
    }

    const { enteId, semana, ano } = req.query as Record<string, string>;
    const numericSemana = Number(semana);
    const numericAno = Number(ano);

    if (!enteId || !Number.isInteger(numericSemana) || !Number.isInteger(numericAno)) {
      return res.status(400).json({
        success: false,
        error: 'Se requieren enteId, semana y ano.'
      });
    }

    if (!EnteRoleService.canReadEnteWorkflow(usuarioId, enteId, req.user?.rolSistema)) {
      return res.status(403).json({
        success: false,
        error: `No posee roles RACI ni privilegios de consulta sobre el ente '${enteId}'.`
      });
    }

    return res.json({
      success: true,
      resumen: MonthlyConsolidationService.buildWeeklyDailySummary(enteId, numericSemana, numericAno)
    });
  } catch (error) {
    console.error('Error al consultar resumen semanal:', error);
    return res.status(500).json({
      success: false,
      error: 'No fue posible consultar el resumen semanal de capturas diarias.'
    });
  }
});

/**
 * Guarda una captura (semanal, diaria o mensual directa) garantizando
 * idempotencia matemática y validando la ventana temporal en servidor.
 * El usuario responsable se deriva del token de sesión, no del cuerpo HTTP.
 */
capturaRouter.post('/captura/guardar', (req: AuthenticatedRequest, res) => {
  try {
    const {
      semana,
      ano = 2026,
      enteId,
      fechaReferencia,
      payload,
      indicadores
    } = req.body || {};
    const rawTipo = req.body?.tipoPeriodo;
    const tipoPeriodo = rawTipo ? String(rawTipo).trim().toUpperCase() : 'SEMANAL';
    const usuarioId = req.user?.sub;

    if (!usuarioId) {
      return res.status(401).json({
        success: false,
        error: 'Sesión no válida para registrar capturas.'
      });
    }

    if (!['DIARIA', 'SEMANAL', 'MENSUAL_DIRECTA'].includes(tipoPeriodo)) {
      return res.status(400).json({
        success: false,
        error: "tipoPeriodo inválido. Valores permitidos: 'DIARIA', 'SEMANAL', 'MENSUAL_DIRECTA'."
      });
    }

    if (!enteId) {
      return res.status(400).json({
        success: false,
        error: 'El campo enteId es estrictamente obligatorio.'
      });
    }

    if (req.user?.rolSistema === 'MINISTRO') {
      return res.status(403).json({
        success: false,
        error: 'El Ministro tiene acceso de solo lectura y no puede registrar capturas.'
      });
    }

    // Separación de funciones: solo el OPERADOR_ENTE del ente captura.
    const authorization = EnteRoleService.canCaptureEnte(usuarioId, String(enteId));
    if (!authorization.allowed) {
      return res.status(403).json({
        success: false,
        error: `No está autorizado a registrar capturas del ente '${enteId}'. Se requiere el rol OPERADOR_ENTE asignado a ese ente.`
      });
    }

    const safePayload = payload || {};
    const auditHash = crypto
      .createHash('sha256')
      .update(JSON.stringify(safePayload))
      .digest('hex');
    const safeIndicadores = Array.isArray(indicadores) ? indicadores : [];

    if (tipoPeriodo === 'SEMANAL') {
      if (!semana) {
        return res.status(400).json({
          success: false,
          error: 'Los campos semana y enteId son estrictamente obligatorios.'
        });
      }

      const numericWeek = Number(semana);
      const numericYear = Number(ano);

      if (!Number.isInteger(numericWeek) || numericWeek < 1 || numericWeek > 53) {
        return res.status(400).json({
          success: false,
          error: 'La semana epidemiológica debe ser un entero entre 1 y 53.'
        });
      }

      if (!Number.isInteger(numericYear) || numericYear < 2026) {
        return res.status(400).json({
          success: false,
          error: 'El año del corte debe ser un entero mayor o igual a 2026.'
        });
      }

      // Regla institucional: captura semanal habilitada solo los viernes hasta 23:59.
      if (!requireWindow('SEMANAL', undefined, res)) return;

      const weekRange = getIsoRangeForEpiWeek(numericWeek, numericYear);
      SqliteStore.ensurePeriodoCaptura({
        id: `SEMANAL-${numericYear}-W${String(numericWeek).padStart(2, '0')}`,
        tipo: 'SEMANAL',
        ano: numericYear,
        semana: numericWeek,
        fechaReferencia: weekRange.viernesReferencia,
        periodoDesde: weekRange.periodoDesde,
        periodoHasta: weekRange.periodoHasta,
        fechaLimite: `${PeriodCalendarService.getLocalParts().dateIso} 23:59:59`
      });

      const idempotencyKey = `${numericYear}-W${String(numericWeek).padStart(2, '0')}-${enteId}`;
      const result = SqliteStore.saveCapturaSemanal({
        semana: numericWeek,
        ano: numericYear,
        enteId: String(enteId),
        usuarioId,
        idempotencyKey,
        auditHash,
        payload: safePayload,
        indicadores: safeIndicadores,
        auditContext: {
          actorRole: req.user?.rolSistema,
          sessionId: req.session?.id
        }
      });

      if (!result.success) return res.status(409).json(result);
      return res.json({ ...result, tipoPeriodo: 'SEMANAL' });
    }

    if (tipoPeriodo === 'DIARIA') {
      const local = PeriodCalendarService.getLocalParts();
      const targetDate = fechaReferencia ? String(fechaReferencia) : local.dateIso;

      if (!requireWindow('DIARIA', targetDate, res)) return;

      const week = getEpiWeekForIsoDate(targetDate);
      const periodoId = SqliteStore.ensurePeriodoCaptura({
        id: `DIARIA-${targetDate}`,
        tipo: 'DIARIA',
        ano: local.year,
        mes: local.month,
        semana: week.semana,
        fechaReferencia: targetDate,
        periodoDesde: targetDate,
        periodoHasta: targetDate,
        fechaLimite: `${targetDate} 23:59:59`
      });

      const result = SqliteStore.saveCapturaPeriodica({
        tipoPeriodo: 'DIARIA',
        periodoId,
        enteId: String(enteId),
        fechaReferencia: targetDate,
        periodoDesde: targetDate,
        periodoHasta: targetDate,
        usuarioId,
        idempotencyKey: `DIARIA-${targetDate}-${enteId}`,
        auditHash,
        payload: safePayload,
        indicadores: safeIndicadores,
        auditContext: {
          actorRole: req.user?.rolSistema,
          sessionId: req.session?.id
        }
      });

      if (!result.success) return res.status(409).json(result);
      return res.json(result);
    }

    // MENSUAL_DIRECTA: bloque editable solo el último viernes del mes.
    const local = PeriodCalendarService.getLocalParts();
    const currentMonth = `${local.year}-${String(local.month).padStart(2, '0')}`;
    const targetMonth = fechaReferencia ? String(fechaReferencia) : currentMonth;

    if (!requireWindow('MENSUAL_DIRECTA', targetMonth, res)) return;

    const lastDay = new Date(Date.UTC(local.year, local.month, 0, 12)).getUTCDate();
    const periodoId = SqliteStore.ensurePeriodoCaptura({
      id: `MENSUAL-${targetMonth}`,
      tipo: 'MENSUAL_DIRECTA',
      ano: local.year,
      mes: local.month,
      fechaReferencia: targetMonth,
      periodoDesde: `${targetMonth}-01`,
      periodoHasta: `${targetMonth}-${String(lastDay).padStart(2, '0')}`,
      fechaLimite: `${local.dateIso} 23:59:59`
    });

    const result = SqliteStore.saveCapturaPeriodica({
      tipoPeriodo: 'MENSUAL_DIRECTA',
      periodoId,
      enteId: String(enteId),
      fechaReferencia: targetMonth,
      periodoDesde: `${targetMonth}-01`,
      periodoHasta: `${targetMonth}-${String(lastDay).padStart(2, '0')}`,
      usuarioId,
      idempotencyKey: `MENSUAL-${targetMonth}-${enteId}`,
      auditHash,
      payload: safePayload,
      indicadores: safeIndicadores,
      auditContext: {
        actorRole: req.user?.rolSistema,
        sessionId: req.session?.id
      }
    });

    if (!result.success) return res.status(409).json(result);
    return res.json(result);
  } catch (error: any) {
    console.error('Error al guardar captura:', error);
    res.status(500).json({
      success: false,
      error: 'No fue posible registrar la captura.'
    });
  }
});

/**
 * Envía una captura (semanal, diaria o mensual directa) a revisión del coordinador RACI.
 */
capturaRouter.post('/captura/enviar', (req: AuthenticatedRequest, res) => {
  try {
    const usuarioId = req.user?.sub;
    if (!usuarioId) {
      return res.status(401).json({ success: false, error: 'Sesión no válida.' });
    }

    const { capturaId, semana, ano, enteId, tipoPeriodo, fechaReferencia } = req.body || {};
    let found: AnyCapture | null = null;

    if (capturaId) {
      found = findAnyCaptureById(String(capturaId));
    } else if (semana && ano && enteId) {
      const weekly = SqliteStore.getCapturaDeCorte(String(enteId), Number(semana), Number(ano));
      if (weekly) found = { tipo: 'SEMANAL', captura: weekly };
    } else if (
      enteId &&
      fechaReferencia &&
      (tipoPeriodo === 'DIARIA' || tipoPeriodo === 'MENSUAL_DIRECTA')
    ) {
      const periodic = SqliteStore.getCapturaPeriodica(tipoPeriodo, String(fechaReferencia), String(enteId));
      if (periodic) found = { tipo: 'PERIODICA', captura: periodic };
    }

    if (!found || !found.captura) {
      return res.status(404).json({
        success: false,
        error: 'No existe captura registrada para el ente y periodo indicados.'
      });
    }

    const captura = found.captura;
    if (!EnteRoleService.hasRoleInEnte(usuarioId, captura.enteId, 'OPERADOR_ENTE')) {
      return res.status(403).json({
        success: false,
        error: `Solo el OPERADOR_ENTE asignado al ente '${captura.enteId}' puede enviar la captura a revisión.`
      });
    }

    const result = found.tipo === 'PERIODICA'
      ? SqliteStore.enviarCapturaPeriodicaARevision({
          capturaId: captura.id,
          actorId: usuarioId,
          actorRole: req.user?.rolSistema,
          sessionId: req.session?.id
        })
      : SqliteStore.enviarCapturaARevision({
          capturaId: captura.id,
          actorId: usuarioId,
          actorRole: req.user?.rolSistema,
          sessionId: req.session?.id
        });

    return res.status(result.success ? 200 : 409).json(result);
  } catch (error) {
    console.error('Error al enviar captura a revisión:', error);
    return res.status(500).json({
      success: false,
      error: 'No fue posible enviar la captura a revisión.'
    });
  }
});

/**
 * Revisión del coordinador del ente: APROBAR (carga definitiva) u OBSERVAR.
 */
capturaRouter.post('/captura/revisar', (req: AuthenticatedRequest, res) => {
  try {
    const usuarioId = req.user?.sub;
    if (!usuarioId) {
      return res.status(401).json({ success: false, error: 'Sesión no válida.' });
    }

    const { capturaId, decision, comentario } = req.body || {};
    const normalizedDecision = String(decision || '').trim().toUpperCase();

    if (!capturaId || !['APROBAR', 'OBSERVAR'].includes(normalizedDecision)) {
      return res.status(400).json({
        success: false,
        error: "Debe indicar capturaId y decision ('APROBAR' u 'OBSERVAR')."
      });
    }

    const found = findAnyCaptureById(String(capturaId));
    if (!found || !found.captura) {
      return res.status(404).json({ success: false, error: 'La captura indicada no existe.' });
    }

    const captura = found.captura;
    if (!EnteRoleService.canReviewEnte(usuarioId, captura.enteId)) {
      return res.status(403).json({
        success: false,
        error: `Se requiere el rol COORDINADOR_INDICADORES_ENTE asignado al ente '${captura.enteId}' para revisar la captura.`
      });
    }

    const result = found.tipo === 'PERIODICA'
      ? SqliteStore.revisarCapturaPeriodica({
          capturaId: captura.id,
          revisorId: usuarioId,
          revisorRole: req.user?.rolSistema,
          sessionId: req.session?.id,
          decision: normalizedDecision as 'APROBAR' | 'OBSERVAR',
          comentario: comentario ? String(comentario) : undefined
        })
      : SqliteStore.revisarCaptura({
          capturaId: captura.id,
          revisorId: usuarioId,
          revisorRole: req.user?.rolSistema,
          sessionId: req.session?.id,
          decision: normalizedDecision as 'APROBAR' | 'OBSERVAR',
          comentario: comentario ? String(comentario) : undefined
        });

    if (!result.success) {
      return res.status(errorStatusForDecision(result.message)).json(result);
    }

    return res.json(result);
  } catch (error) {
    console.error('Error al revisar captura:', error);
    return res.status(500).json({
      success: false,
      error: 'No fue posible registrar la decisión de revisión.'
    });
  }
});

/**
 * Consulta del estado RACI de una captura y su historial inmutable.
 * Acepta capturaId, o bien enteId con (semana, ano) o (tipoPeriodo, fechaReferencia).
 */
capturaRouter.get('/captura/estado', (req: AuthenticatedRequest, res) => {
  try {
    const usuarioId = req.user?.sub;
    if (!usuarioId) {
      return res.status(401).json({ success: false, error: 'Sesión no válida.' });
    }

    const { capturaId, enteId, semana, ano, tipoPeriodo, fechaReferencia } = req.query as Record<string, string>;
    let found: AnyCapture | null = null;

    if (capturaId) {
      found = findAnyCaptureById(capturaId);
    } else if (enteId && tipoPeriodo && fechaReferencia) {
      if (tipoPeriodo === 'DIARIA' || tipoPeriodo === 'MENSUAL_DIRECTA') {
        const periodic = SqliteStore.getCapturaPeriodica(tipoPeriodo, fechaReferencia, enteId);
        if (periodic) found = { tipo: 'PERIODICA', captura: periodic };
      } else if (tipoPeriodo === 'SEMANAL' && semana && ano) {
        const weekly = SqliteStore.getCapturaDeCorte(enteId, Number(semana), Number(ano));
        if (weekly) found = { tipo: 'SEMANAL', captura: weekly };
      }
    } else if (enteId && semana && ano) {
      const weekly = SqliteStore.getCapturaDeCorte(enteId, Number(semana), Number(ano));
      if (weekly) found = { tipo: 'SEMANAL', captura: weekly };
    }

    const captura = found?.captura || null;
    const targetEnte = captura?.enteId || enteId;
    if (!targetEnte) {
      return res.status(400).json({
        success: false,
        error: 'Indique capturaId o los parámetros del periodo (enteId, semana/ano o tipoPeriodo/fechaReferencia).'
      });
    }

    if (!EnteRoleService.canReadEnteWorkflow(usuarioId, targetEnte, req.user?.rolSistema)) {
      return res.status(403).json({
        success: false,
        error: `No posee roles RACI ni privilegios de consulta sobre el ente '${targetEnte}'.`
      });
    }

    const captureRoles = EnteRoleService.getUserRolesForEnte(usuarioId, targetEnte);
    const captureAuthz = EnteRoleService.canCaptureEnte(usuarioId, targetEnte);

    return res.json({
      success: true,
      captura,
      historial: captura ? SqliteStore.getCapturaHistorial(captura.id) : [],
      permisos: {
        rolesEnte: captureRoles,
        puedeCapturar: captureAuthz.allowed,
        puedeEnviar: captureRoles.includes('OPERADOR_ENTE'),
        puedeRevisar: EnteRoleService.canReviewEnte(usuarioId, targetEnte),
        esAutorDeCaptura: Boolean(
          captura && (captura.usuarioId === usuarioId || captura.enviadoPor === usuarioId)
        )
      }
    });
  } catch (error) {
    console.error('Error al consultar estado de captura:', error);
    return res.status(500).json({
      success: false,
      error: 'No fue posible consultar el estado de la captura.'
    });
  }
});

/**
 * Bandeja de revisión: capturas visibles para el usuario según sus roles RACI
 * (semanales, diarias y mensuales directas).
 */
capturaRouter.get('/captura/bandeja', (req: AuthenticatedRequest, res) => {
  try {
    const usuarioId = req.user?.sub;
    if (!usuarioId) {
      return res.status(401).json({ success: false, error: 'Sesión no válida.' });
    }

    const { enteId, estado, semana, ano, tipoPeriodo, fechaReferencia } = req.query as Record<string, string>;
    const rolSistema = req.user?.rolSistema || '';

    let allowedEntes: string[] = [];
    if (GLOBAL_WORKFLOW_READERS.has(rolSistema)) {
      allowedEntes = [];
    } else {
      allowedEntes = EnteRoleService.getUserEnteIds(usuarioId);
      if (allowedEntes.length === 0) {
        return res.json({ success: true, count: 0, capturas: [] });
      }
    }

    const includeWeekly = !tipoPeriodo || tipoPeriodo === 'SEMANAL';
    const includePeriodic = !tipoPeriodo || tipoPeriodo === 'DIARIA' || tipoPeriodo === 'MENSUAL_DIRECTA';

    const weeklyCaptures = includeWeekly
      ? SqliteStore.getCapturas({
          enteId: enteId || undefined,
          estado: estado || undefined,
          semana: semana ? Number(semana) : undefined,
          ano: ano ? Number(ano) : undefined
        })
      : [];

    const periodicCaptures = includePeriodic
      ? SqliteStore.getCapturasPeriodicas({
          tipoPeriodo:
            tipoPeriodo === 'DIARIA' || tipoPeriodo === 'MENSUAL_DIRECTA'
              ? tipoPeriodo
              : undefined,
          enteId: enteId || undefined,
          estado: estado || undefined,
          fechaReferencia: fechaReferencia || undefined
        })
      : [];

    const allCaptures = [...weeklyCaptures, ...periodicCaptures].filter(captura => {
      if (allowedEntes.length > 0 && !allowedEntes.includes(captura.enteId)) return false;
      return true;
    });

    return res.json({ success: true, count: allCaptures.length, capturas: allCaptures });
  } catch (error) {
    console.error('Error al consultar bandeja de capturas:', error);
    return res.status(500).json({
      success: false,
      error: 'No fue posible consultar la bandeja de capturas.'
    });
  }
});
