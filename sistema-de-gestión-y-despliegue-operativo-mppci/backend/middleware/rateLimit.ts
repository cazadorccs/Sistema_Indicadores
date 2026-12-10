import { Request, Response, NextFunction } from 'express';

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

function clientKey(req: Request): string {
  const trustProxy = !!req.app.get('trust proxy');
  const forwarded = trustProxy ? req.headers['x-forwarded-for'] : undefined;
  const ip = Array.isArray(forwarded)
    ? forwarded[0]
    : (forwarded ? String(forwarded).split(',')[0].trim() : req.ip);
  return ip || 'unknown';
}

/**
 * Limitador de tasa básico en memoria, suficiente para contener fuerza bruta
 * elemental mientras se integra una solución distribuida (Redis/equivalente).
 */
export function rateLimit(options: {
  keyPrefix: string;
  windowMs: number;
  max: number;
}) {
  const { keyPrefix, windowMs, max } = options;

  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${keyPrefix}:${clientKey(req)}`;
    const now = Date.now();

    // Limpieza oportunista para evitar crecimiento ilimitado del mapa.
    if (buckets.size > 10_000) {
      for (const [bucketKey, value] of buckets) {
        if (value.resetAt <= now) buckets.delete(bucketKey);
      }
    }

    const bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    bucket.count += 1;
    if (bucket.count > max) {
      const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({
        success: false,
        error: 'Demasiados intentos. Espere unos minutos antes de reintentar.'
      });
    }

    return next();
  };
}
