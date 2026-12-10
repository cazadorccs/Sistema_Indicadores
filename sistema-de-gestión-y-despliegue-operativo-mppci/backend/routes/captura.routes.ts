import { Router } from 'express';
import { SqliteStore } from '../db/sqliteStore';
import { AuthenticatedRequest } from '../middleware/authMiddleware';
import crypto from 'node:crypto';

export const capturaRouter = Router();

/**
 * Guarda una captura semanal en SQLite garantizando idempotencia matemática.
 * El usuario responsable se deriva del token de sesión, no del cuerpo HTTP.
 */
capturaRouter.post('/captura/guardar', (req: AuthenticatedRequest, res) => {
  try {
    const { semana, ano = 2026, enteId, payload, indicadores } = req.body;
    const usuarioId = req.user?.sub;

    if (!usuarioId) {
      return res.status(401).json({
        success: false,
        error: 'Sesión no válida para registrar capturas.'
      });
    }

    if (!semana || !enteId) {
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

    // Un operador solo puede registrar capturas de su propio ente.
    // Los roles de dirección pueden supervisar/capturar en nombre de un ente.
    // MINISTRO tiene solo acceso de lectura, no puede guardar capturas.
    const privilegedRoles = ['SUPER_ADMIN', 'VICEMINISTRO', 'DIRECTOR_GENERAL'];
    if (
      !privilegedRoles.includes(req.user?.rolSistema || '') &&
      req.user?.enteAdscrito !== enteId
    ) {
      return res.status(403).json({
        success: false,
        error: 'No está autorizado a registrar capturas para un ente distinto al suyo.'
      });
    }

    const idempotencyKey = `${numericYear}-W${String(numericWeek).padStart(2, '0')}-${enteId}`;
    const auditHash = crypto
      .createHash('sha256')
      .update(JSON.stringify(payload || {}))
      .digest('hex');

    // MINISTRO tiene solo acceso de lectura, no puede guardar capturas
    if (req.user?.rolSistema === 'MINISTRO') {
      return res.status(403).json({
        success: false,
        error: 'El Ministro tiene acceso de solo lectura y no puede registrar capturas.'
      });
    }

    const result = SqliteStore.saveCapturaSemanal({
      semana: numericWeek,
      ano: numericYear,
      enteId,
      usuarioId,
      idempotencyKey,
      auditHash,
      payload: payload || {},
      indicadores: Array.isArray(indicadores) ? indicadores : [],
      auditContext: {
        actorRole: req.user?.rolSistema,
        sessionId: req.session?.id
      }
    });

    if (!result.success) {
      return res.status(409).json(result);
    }

    res.json(result);
  } catch (error: any) {
    console.error('Error al guardar captura semanal:', error);
    res.status(500).json({
      success: false,
      error: 'No fue posible registrar la captura semanal.'
    });
  }
});
