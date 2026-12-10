#!/usr/bin/env node
/**
 * Ejecutor de pruebas aislado.
 *
 * Garantiza que `npm test` nunca escriba sobre la base de datos de desarrollo
 * (backend/data/sgdo_soberano.db). Cada ejecución usa un archivo SQLite
 * temporal y un secreto de sesión exclusivo de pruebas.
 */

import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const testDir = mkdtempSync(join(tmpdir(), 'sgdo-test-'));
const testSecret = 'test-session-secret-sgdo-vscc-2026-only-for-tests';

const env = {
  ...process.env,
  NODE_ENV: 'test',
  // Cada proceso de prueba crea su propio archivo dentro de este directorio.
  DB_PATH: testDir,
  SESSION_SECRET: testSecret,
};

const result = spawnSync(
  process.execPath,
  ['--import', 'tsx', '--test', 'tests/**/*.test.ts'],
  { stdio: 'inherit', env }
);

try {
  rmSync(testDir, { recursive: true, force: true });
} catch {
  // La limpieza del directorio temporal no debe ocultar el resultado de las pruebas.
}

process.exit(result.status ?? 1);
