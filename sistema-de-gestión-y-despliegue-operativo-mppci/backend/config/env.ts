import 'dotenv/config';

function parseOptionalBoolean(value: string | undefined): boolean | undefined {
  if (value === undefined) return undefined;
  const normalized = value.trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'off'].includes(normalized)) return false;
  return undefined;
}

/**
 * Este módulo debe importarse antes que cualquier servicio que lea variables
 * de entorno (tokenService, database, sqliteStore, etc.).
 */
export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: process.env.PORT ? parseInt(process.env.PORT, 10) : 3000,
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:3000,http://127.0.0.1:3000')
    .split(',')
    .map(value => value.trim())
    .filter(Boolean),
  /**
   * Atributo Secure de las cookies de sesión/CSRF:
   * - true: siempre Secure (requiere HTTPS).
   * - false: nunca Secure (operación explícita solo HTTP).
   * - undefined: automático; en producción solo si la solicitud llega por HTTPS.
   */
  cookieSecure: parseOptionalBoolean(process.env.COOKIE_SECURE),
};
