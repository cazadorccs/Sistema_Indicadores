import 'dotenv/config';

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
};
