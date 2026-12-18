import { Router } from 'express';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import { EnteRoleService } from '../services/enteRoleService';
import { MonthlyConsolidationService } from '../services/monthlyConsolidationService';

export const consolidadosRouter = Router();

function canManageConsolidation(req: AuthenticatedRequest, enteId: string): boolean {
  const userId = req.user?.sub;
  if (!userId) return false;
  if (EnteRoleService.canReviewEnte(userId, enteId)) return true;
  return ['SUPER_ADMIN', 'VICEMINISTRO'].includes(req.user?.rolSistema || '');
}

/**
 * Vista mensual consolidada de solo lectura. Si existe una instantánea
 * persistida la devuelve; si no, calcula una vista previa sin escribir.
 */
consolidadosRouter.get('/consolidados/mensuales', (req: AuthenticatedRequest, res) => {
  try {
    const { enteId, ano, mes } = req.query as Record<string, string>;
    const numericAno = Number(ano);
    const numericMes = Number(mes);

    if (!enteId || !Number.isInteger(numericAno) || !Number.isInteger(numericMes)) {
      return res.status(400).json({
        success: false,
        error: 'Se requieren los parámetros enteId, ano y mes.'
      });
    }

    if (!EnteRoleService.canReadEnteWorkflow(req.user!.sub, enteId, req.user?.rolSistema)) {
      return res.status(403).json({
        success: false,
        error: `No posee roles RACI ni privilegios de consulta sobre el ente '${enteId}'.`
      });
    }

    const consolidado = MonthlyConsolidationService.getView(enteId, numericAno, numericMes);
    return res.json({
      success: true,
      soloLectura: true,
      consolidado
    });
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      error: error?.message || 'No fue posible consultar el consolidado mensual.'
    });
  }
});

/**
 * Genera y persiste una instantánea del consolidado mensual con sus
 * advertencias y fuentes; no bloquea por datos faltantes.
 */
consolidadosRouter.post('/consolidados/mensuales/generar', (req: AuthenticatedRequest, res) => {
  try {
    const { enteId, ano, mes } = req.body || {};
    const numericAno = Number(ano);
    const numericMes = Number(mes);

    if (!enteId || !Number.isInteger(numericAno) || !Number.isInteger(numericMes)) {
      return res.status(400).json({
        success: false,
        error: 'Se requieren enteId, ano y mes.'
      });
    }

    if (!canManageConsolidation(req, String(enteId))) {
      return res.status(403).json({
        success: false,
        error: `Se requiere COORDINADOR_INDICADORES_ENTE del ente '${enteId}' para generar el consolidado.`
      });
    }

    const result = MonthlyConsolidationService.generate({
      enteId: String(enteId),
      ano: numericAno,
      mes: numericMes,
      actorId: req.user!.sub,
      actorRole: req.user?.rolSistema,
      sessionId: req.session?.id
    });

    return res.status(result.success ? 200 : 409).json(result);
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      error: error?.message || 'No fue posible generar el consolidado mensual.'
    });
  }
});

/**
 * Aprueba la instantánea generada. El consolidado aprobado es inmutable.
 */
consolidadosRouter.post('/consolidados/mensuales/aprobar', (req: AuthenticatedRequest, res) => {
  try {
    const { enteId, ano, mes } = req.body || {};
    const numericAno = Number(ano);
    const numericMes = Number(mes);

    if (!enteId || !Number.isInteger(numericAno) || !Number.isInteger(numericMes)) {
      return res.status(400).json({
        success: false,
        error: 'Se requieren enteId, ano y mes.'
      });
    }

    if (!canManageConsolidation(req, String(enteId))) {
      return res.status(403).json({
        success: false,
        error: `Se requiere COORDINADOR_INDICADORES_ENTE del ente '${enteId}' para aprobar el consolidado.`
      });
    }

    const result = MonthlyConsolidationService.approve({
      enteId: String(enteId),
      ano: numericAno,
      mes: numericMes,
      actorId: req.user!.sub,
      actorRole: req.user?.rolSistema,
      sessionId: req.session?.id
    });

    return res.status(result.success ? 200 : 409).json(result);
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      error: error?.message || 'No fue posible aprobar el consolidado mensual.'
    });
  }
});
