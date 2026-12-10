import { Router } from 'express';
import { AuditService } from '../services/auditService';

export const auditRouter = Router();

auditRouter.get('/audit/events', (req, res) => {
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

auditRouter.get('/audit/verify', (_req, res) => {
  const result = AuditService.verifyChain();
  res.status(result.valid ? 200 : 409).json({
    success: result.valid,
    ...result
  });
});
