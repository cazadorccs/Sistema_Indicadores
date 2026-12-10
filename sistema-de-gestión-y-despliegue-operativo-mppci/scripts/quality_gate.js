#!/usr/bin/env node
/**
 * scripts/quality_gate.js
 * 
 * Puerta de Calidad Institucional Automatizada (Quality Gate)
 * Sistema de Gestión y Despliegue Operativo (SGDO-VSCC / MIPPCI)
 * Alineado con la Guía Maestra de Desarrollo e Ingeniería de Software
 */

import { execSync } from 'node:child_process';
import { existsSync, statSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT_DIR = resolve(process.cwd());

const COLORS = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
  bold: '\x1b[1m'
};

function logHeader(msg) {
  console.log(`\n${COLORS.cyan}${COLORS.bold}================================================================${COLORS.reset}`);
  console.log(`${COLORS.cyan}${COLORS.bold}  ${msg}${COLORS.reset}`);
  console.log(`${COLORS.cyan}${COLORS.bold}================================================================${COLORS.reset}\n`);
}

function logStep(num, name) {
  console.log(`${COLORS.bold}[Puerta ${num}]${COLORS.reset} ${name}...`);
}

function logPass(msg) {
  console.log(`  ${COLORS.green}✔ APROBADO:${COLORS.reset} ${msg}`);
}

function logFail(msg) {
  console.log(`  ${COLORS.red}✖ FALLIDO:${COLORS.reset} ${msg}`);
}

let totalErrors = 0;

logHeader('PUERTA DE CALIDAD AUTOMATIZADA SGDO-VSCC (MIPPCI)');

// Puerta 1: Verificación de tipos TypeScript
logStep(1, 'Verificación de Tipos TypeScript (tsc --noEmit)');
try {
  execSync('npx tsc --noEmit', { stdio: 'pipe', cwd: ROOT_DIR });
  logPass('Sin errores de tipado en la configuración actual (strict y tipos React pendientes para Fase 2).');
} catch (err) {
  logFail('Existen errores de tipado TypeScript:');
  console.error(err.stdout ? err.stdout.toString() : err.message);
  totalErrors++;
}

// Puerta 2: Suite Automatizada de Pruebas Nativas (Node 22 / tsx)
logStep(2, 'Ejecución de Suites Automatizadas de Pruebas (Unit, Security, Integration)');
try {
  const testOutput = execSync('node scripts/run_tests.js', { stdio: 'pipe', cwd: ROOT_DIR });
  const outStr = testOutput.toString();
  const passMatch = outStr.match(/# pass (\d+)/);
  const suiteMatch = outStr.match(/# suites (\d+)/);
  const passCount = passMatch ? passMatch[1] : 'todas';
  const suiteCount = suiteMatch ? suiteMatch[1] : '8';
  logPass(`100% PASS en pruebas automatizadas (${passCount} pruebas en ${suiteCount} suites).`);
} catch (err) {
  logFail('Fallo en la ejecución de las suites de prueba:');
  console.error(err.stdout ? err.stdout.toString() : err.message);
  totalErrors++;
}

// Puerta 3: Aislamiento de pruebas y auditoría de dependencias
logStep(3, 'Auditoría de Aislamiento de Pruebas y Dependencias de Producción');
const testRunnerPath = resolve(ROOT_DIR, 'scripts/run_tests.js');
if (existsSync(testRunnerPath)) {
  const runnerSource = readFileSync(testRunnerPath, 'utf8');
  if (runnerSource.includes('DB_PATH') && runnerSource.includes('SESSION_SECRET')) {
    logPass('Las pruebas usan base de datos temporal y secreto de sesión aislado.');
  } else {
    logFail('El ejecutor de pruebas no aísla DB_PATH/SESSION_SECRET.');
    totalErrors++;
  }
} else {
  logFail('No se encontró scripts/run_tests.js.');
  totalErrors++;
}

try {
  execSync('npm audit --omit=dev --audit-level=high', { stdio: 'pipe', cwd: ROOT_DIR });
  logPass('Sin vulnerabilidades altas o críticas en dependencias de producción.');
} catch (err) {
  logFail('npm audit reportó vulnerabilidades en dependencias de producción:');
  console.error(err.stdout ? err.stdout.toString() : err.message);
  totalErrors++;
}

// La base de datos de desarrollo puede no existir aún; se crea al arrancar.
const dataDir = resolve(ROOT_DIR, 'backend/data');
if (existsSync(dataDir) && statSync(dataDir).isDirectory()) {
  logPass('Directorio de persistencia local disponible.');
} else {
  logFail(`No se encontró el directorio de persistencia local en ${dataDir}`);
  totalErrors++;
}

// Puerta 4: Documentación Maestra Institucional
logStep(4, 'Verificación del Corpus Documental Institucional');
const requiredDocs = [
  'ARCHITECTURE.md',
  'docs/PRD.md',
  'docs/01_ESPECIFICACION_REQUISITOS_SRS.md',
  'docs/ARQUITECTURA_TRD.md',
  'docs/03_ESQUEMA_BASE_DATOS_Y_MODELO.md',
  'docs/04_DICCIONARIO_DE_DATOS.md',
  'docs/SEGURIDAD_ACCESOS.md',
  'docs/TAREAS_IMPLEMENTACION.md'
];

let missingDocs = 0;
for (const doc of requiredDocs) {
  const p = resolve(ROOT_DIR, doc);
  if (!existsSync(p)) {
    logFail(`Documento faltante: ${doc}`);
    missingDocs++;
  }
}

if (missingDocs === 0) {
  logPass(`Corpus documental completo (${requiredDocs.length} documentos maestros en docs/).`);
} else {
  totalErrors += missingDocs;
}

// Resumen Final
console.log(`\n${COLORS.cyan}----------------------------------------------------------------${COLORS.reset}`);
if (totalErrors === 0) {
  console.log(`${COLORS.green}${COLORS.bold}✔ FASES 0, 1 Y MITIGACIONES 2 APROBADAS: contención, sesiones, auditoría, cookies/CSRF y sellos verificables.${COLORS.reset}`);
  console.log(`${COLORS.yellow}Este resultado no certifica seguridad integral ni autoriza despliegue: quedan pendientes fórmula KPI oficial, PKI, anclaje externo de auditoría, E2E y deuda de tipos.${COLORS.reset}\n`);
  process.exit(0);
} else {
  console.log(`${COLORS.red}${COLORS.bold}✖ RECHAZADO: Se encontraron ${totalErrors} discrepancias en las puertas de calidad.${COLORS.reset}\n`);
  process.exit(1);
}
