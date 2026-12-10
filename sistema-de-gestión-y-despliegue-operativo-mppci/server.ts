import path from 'node:path';
import express from 'express';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { app } from './backend/app';
import { SessionService } from './backend/services/sessionService';
import { AuditService } from './backend/services/auditService';

dotenv.config();

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

// ==========================================
// VITE DEV MIDDLEWARE / STATIC ASSETS
// ==========================================
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[MPPCI System] Server running on http://0.0.0.0:${PORT}`);
    console.log(`[MPPCI System] Persistencia activa en SQLite Soberano (backend/data/sgdo_soberano.db)`);

    const cleanup = () => {
      const removed = SessionService.cleanupExpired(30);
      if (removed > 0) {
        AuditService.logEvent({
          eventType: 'SESSIONS_CLEANED',
          actorId: 'SYSTEM',
          actorRole: 'SYSTEM',
          entityType: 'sesion',
          result: 'SUCCESS',
          details: { retentionDays: 30, removed }
        });
        console.log(`[Seguridad] Sesiones expiradas eliminadas: ${removed}`);
      }
    };

    cleanup();
    setInterval(cleanup, 6 * 60 * 60 * 1000).unref();
  });
}

startServer();
