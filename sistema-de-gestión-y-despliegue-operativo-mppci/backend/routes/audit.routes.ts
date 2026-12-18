import { Router } from 'express';
import { AuditService } from '../services/auditService';
import {
  authenticateToken,
  csrfProtection,
  requireRoles
} from '../middleware/authMiddleware';

export const auditRouter = Router();

// La autorización se declara por ruta para no bloquear otros routers
// montados bajo el mismo prefijo /api/v1.
const auditGuards = [
  authenticateToken,
  csrfProtection,
  requireRoles('AUDITOR_CONTRALOR', 'MINISTRO', 'SUPER_ADMIN')
];

auditRouter.get('/audit/events', ...auditGuards, (req, res) => {
  const { eventType, actorId, entityType, entityId, limit, offset } = req.query as Record<string, string>;

  const result = AuditService.listEvents({
    eventType,
    actorId,
    entityType,
    entityId,
    limit: limit ? Number(limit) : undefined,
    offset: offset ? Number(offset) : undefined
  });

  res.json({
    success: true,
    total: result.total,
    events: result.events
  });
});

auditRouter.get('/audit/verify', ...auditGuards, (_req, res) => {
  const result = AuditService.verifyChain();
  res.status(result.valid ? 200 : 409).json({
    success: result.valid,
    ...result
  });
});
