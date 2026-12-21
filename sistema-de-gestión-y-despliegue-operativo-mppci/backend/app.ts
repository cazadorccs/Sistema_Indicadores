import './config/env';
import path from 'node:path';
import express from 'express';
import { healthRouter } from './routes/health.routes';
import { notificationsRouter } from './routes/notifications.routes';
import { alertsRouter } from './routes/alerts.routes';
import { dashboardsRouter } from './routes/dashboards.routes';
import { capturaRouter } from './routes/captura.routes';
import { consolidadosRouter } from './routes/consolidados.routes';
import { docsRouter } from './routes/docs.routes';
import { authRouter } from './routes/auth.routes';
import { auditRouter } from './routes/audit.routes';
import { cortesRouter } from './routes/cortes.routes';
import {
  authenticateToken,
  csrfProtection,
  requireExactRole
} from './middleware/authMiddleware';
import { SqliteStore } from './db/sqliteStore';
import { env } from './config/env';

export const app = express();

app.disable('x-powered-by');
// Solo confiar en el proxy si el despliegue lo declara explícitamente.
if (process.env.TRUST_PROXY === 'true') {
  app.set('trust proxy', 1);
}

// Límite reducido: las fotos se procesan en el cliente y se envían como data URL.
app.use(express.json({ limit: '2mb' }));

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  // COOP solo es efectivo en orígenes confiables (HTTPS o localhost). En HTTP
  // de producción el navegador lo ignora y emite una advertencia en consola.
  if (env.nodeEnv !== 'production' || req.secure) {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  }
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');

  const origin = req.headers.origin;
  const originAllowed = !!origin && env.corsOrigins.includes(origin);

  if (originAllowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    res.setHeader('Vary', 'Origin');
  }

  if (req.method === 'OPTIONS') {
    if (origin && !originAllowed) {
      return res.sendStatus(403);
    }
    return res.sendStatus(204);
  }

  // HSTS solo tiene sentido sobre HTTPS; en el despliegue HTTP explícito
  // (sgdo.mippci.gob.ve sin certificado) se omite por completo.
  if (env.nodeEnv === 'production' && req.secure) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  // CSP se mantiene en producción aunque el transporte sea HTTP.
  if (env.nodeEnv === 'production') {
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://unpkg.com",
        "font-src 'self' https://fonts.gstatic.com",
        "img-src 'self' data: blob: https://*.basemaps.cartocdn.com https://*.tile.openstreetmap.org https://server.arcgisonline.com",
        "connect-src 'self'",
        "worker-src 'self'",
        "manifest-src 'self'",
        "frame-ancestors 'self'",
        "base-uri 'self'",
        "form-action 'self'"
      ].join('; ')
    );
  }

  next();
});

// Portal documental institucional: solo accesible para SUPER_ADMIN autenticado.
// Se monta antes de Vite/estáticos para no caer en el fallback SPA.
const DOCS_DIR = path.join(process.cwd(), 'docs');
const DOCS_CSP =
  "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'";
const docsHeaders = (
  _req: express.Request,
  res: express.Response,
  next: express.NextFunction
) => {
  // SAMEORIGIN permite el portal embebido en la SPA y evita el error de
  // bloqueo de iframe incluso cuando la autenticación responde 401/403.
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Content-Security-Policy', DOCS_CSP);
  next();
};
app.use(
  '/docs',
  docsHeaders,
  authenticateToken,
  requireExactRole('SUPER_ADMIN'),
  express.static(DOCS_DIR, {
    setHeaders: (res, filePath) => {
      const lower = filePath.toLowerCase();
      if (lower.endsWith('.md') || lower.endsWith('.yaml') || lower.endsWith('.yml')) {
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      }
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
      res.setHeader('Content-Security-Policy', DOCS_CSP);
    }
  })
);

// Compatibilidad formal /api/v1. Se monta primero para que el middleware
// protegido de /api no intercepte rutas públicas como /api/v1/health.
app.use('/api/v1', healthRouter);
app.use('/api/v1', authRouter);
app.use('/api/v1', authenticateToken, csrfProtection, auditRouter);
app.use('/api/v1', authenticateToken, csrfProtection, cortesRouter);
app.use('/api/v1', authenticateToken, csrfProtection, notificationsRouter);
app.use('/api/v1', authenticateToken, csrfProtection, alertsRouter);
app.use('/api/v1', authenticateToken, csrfProtection, dashboardsRouter);
app.use('/api/v1', authenticateToken, csrfProtection, capturaRouter);
app.use('/api/v1', authenticateToken, csrfProtection, consolidadosRouter);
app.use('/api/v1', authenticateToken, requireExactRole('SUPER_ADMIN'), docsRouter);

// Aliases sin versión: salud, login, formalización y recuperación controlada.
app.use('/api', healthRouter);
app.use('/api', authRouter);

// Rutas operativas sin versión: exigen sesión válida.
app.use('/api', authenticateToken, csrfProtection, auditRouter);
app.use('/api', authenticateToken, csrfProtection, cortesRouter);
app.use('/api', authenticateToken, csrfProtection, notificationsRouter);
app.use('/api', authenticateToken, csrfProtection, alertsRouter);
app.use('/api', authenticateToken, csrfProtection, dashboardsRouter);
app.use('/api', authenticateToken, csrfProtection, capturaRouter);
app.use('/api', authenticateToken, csrfProtection, consolidadosRouter);
app.use('/api', authenticateToken, requireExactRole('SUPER_ADMIN'), docsRouter);

// Inicialización de seguridad: semillas y migración controlada.
SqliteStore.seedUsuariosIfEmpty();

if (process.env.BOOTSTRAP_ADMIN_PASSWORD) {
  // Solo se invalidan hashes históricos cuando existe una vía de bootstrap
  // verificada para recuperar el acceso administrativo.
  SqliteStore.invalidateKnownDefaultCredentials();
} else {
  console.warn(
    '[Seguridad] BOOTSTRAP_ADMIN_PASSWORD no está configurada. ' +
    'Las contraseñas históricas por defecto están bloqueadas en el login. ' +
    'Si no existe un administrador con contraseña válida, ejecute: npm run bootstrap:admin'
  );
}
