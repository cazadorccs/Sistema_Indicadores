import { Router } from 'express';
import { db, withTransaction } from '../db/database';
import { AuditService } from '../services/auditService';
import { KpiService } from '../services/kpiService';
import {
  AuthenticatedRequest,
  authenticateToken,
  csrfProtection,
  requireRoles
} from '../middleware/authMiddleware';

export const cortesRouter = Router();

cortesRouter.post(
  '/cortes/cerrar',
  authenticateToken,
  csrfProtection,
  requireRoles('DIRECTOR_GENERAL', 'SUPER_ADMIN'),
  (req: AuthenticatedRequest, res) => {
  const { corteId, semana, ano } = req.body;

  const corte = corteId
    ? db.prepare('SELECT * FROM cortes_semanales WHERE id = ?').get(corteId) as any
    : db.prepare('SELECT * FROM cortes_semanales WHERE semana = ? AND ano = ?').get(semana, ano) as any;

  if (!corte) {
    return res.status(404).json({ success: false, error: 'Corte semanal no encontrado.' });
  }

  if (corte.estado !== 'ABIERTO') {
    return res.status(409).json({
      success: false,
      error: `El corte ya se encuentra en estado ${corte.estado}.`
    });
  }

  const closedAt = new Date().toISOString();
  let snapshot: ReturnType<typeof KpiService.assertCorteComplete>;

  try {
    snapshot = withTransaction(() => {
      // Solo las capturas aprobadas por el coordinador RACI son carga definitiva.
      const pendientes = db.prepare(`
        SELECT COUNT(*) AS cnt FROM registros_captura
        WHERE corte_id = ? AND estado <> 'APROBADO'
      `).get(corte.id) as { cnt: number };

      if (Number(pendientes.cnt) > 0) {
        throw new Error(
          `El corte ${corte.semana}/${corte.ano} tiene ${pendientes.cnt} captura(s) sin aprobación RACI del coordinador del ente.`
        );
      }

      const currentSnapshot = KpiService.assertCorteComplete(corte.id);
      const snapshotJson = JSON.stringify(currentSnapshot);

      db.prepare(`
        UPDATE cortes_semanales
        SET estado = 'CERRADO',
            fecha_cierre = ?,
            kpi_snapshot_json = ?,
            kpi_formula_version = ?,
            capture_count = ?
        WHERE id = ?
      `).run(
        closedAt,
        snapshotJson,
        currentSnapshot.formulaVersion,
        currentSnapshot.captureCount,
        corte.id
      );

      AuditService.logEvent({
        eventType: 'CORTE_CERRADO',
        actorId: req.user?.sub,
        actorRole: req.user?.rolSistema,
        sessionId: req.session?.id,
        entityType: 'corte',
        entityId: String(corte.id),
        result: 'SUCCESS',
        details: {
          semana: corte.semana,
          ano: corte.ano,
          formulaVersion: currentSnapshot.formulaVersion,
          captureCount: currentSnapshot.captureCount
        }
      });

      return currentSnapshot;
    });
  } catch (error: any) {
    return res.status(409).json({
      success: false,
      error: error.message || 'El corte no está completo para cierre.'
    });
  }

  res.json({
    success: true,
    corte: { ...corte, estado: 'CERRADO', fecha_cierre: closedAt },
    mensaje: `Corte ${corte.semana}/${corte.ano} cerrado formalmente.`
  });
  }
);
