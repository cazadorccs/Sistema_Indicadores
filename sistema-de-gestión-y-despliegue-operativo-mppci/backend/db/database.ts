import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';

const DEFAULT_DB_DIR = path.join(process.cwd(), 'backend', 'data');
const configuredPath = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(DEFAULT_DB_DIR, 'sgdo_soberano.db');

const isTest = process.env.NODE_ENV === 'test';
const DB_PATH = isTest && fs.existsSync(configuredPath) && fs.statSync(configuredPath).isDirectory()
  ? path.join(configuredPath, `sgdo-test-${process.pid}.db`)
  : configuredPath;

const DB_DIR = path.dirname(DB_PATH);
if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true });
}

export { DB_PATH };
export const db = new DatabaseSync(DB_PATH);

// Configuración de alto rendimiento y robustez soberana
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA synchronous = NORMAL;');

// ==========================================
// ESQUEMA RELACIONAL Y TABLAS DE PERSISTENCIA
// ==========================================
export function initDatabaseSchema() {
  db.exec(`
    -- 0. Control de migraciones versionadas
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    );

    -- 1. Tabla de Estado Global del Sistema (Key-Value)
    CREATE TABLE IF NOT EXISTS system_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- 2. Tabla de Cortes Semanales Oficiales
    CREATE TABLE IF NOT EXISTS cortes_semanales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      semana INTEGER NOT NULL CHECK(semana BETWEEN 1 AND 53),
      ano INTEGER NOT NULL CHECK(ano >= 2026),
      estado TEXT NOT NULL DEFAULT 'ABIERTO' CHECK(estado IN ('ABIERTO', 'CERRADO', 'REFRENDADO')),
      fecha_cierre TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE(semana, ano)
    );

    -- 3. Tabla de Registros de Captura (Con Idempotencia Matemática)
    CREATE TABLE IF NOT EXISTS registros_captura (
      id TEXT PRIMARY KEY,
      corte_id INTEGER NOT NULL REFERENCES cortes_semanales(id),
      ente_id TEXT NOT NULL,
      usuario_id TEXT NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      audit_hash TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      UNIQUE(corte_id, ente_id)
    );

    -- 4. Tabla de Indicadores Capturados
    CREATE TABLE IF NOT EXISTS valores_indicador (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      captura_id TEXT NOT NULL REFERENCES registros_captura(id) ON DELETE CASCADE,
      codigo_indicador TEXT NOT NULL,
      valor_calculado REAL NOT NULL,
      variables_json TEXT NOT NULL,
      estatus_evaluacion TEXT NOT NULL CHECK(estatus_evaluacion IN ('OPTIMO', 'ALERTA', 'CRITICO')),
      UNIQUE(captura_id, codigo_indicador)
    );

    -- 5. Cadena Inmutable de Sellos Criptográficos (C-Level)
    CREATE TABLE IF NOT EXISTS sellos_criptograficos (
      selloId TEXT PRIMARY KEY,
      hashCompletoSha256 TEXT NOT NULL UNIQUE,
      timestamp TEXT NOT NULL,
      semanaEpidemiologica INTEGER NOT NULL,
      ministro TEXT NOT NULL,
      cedula TEXT NOT NULL,
      cargo TEXT NOT NULL,
      observaciones TEXT,
      estado TEXT NOT NULL,
      kpisSellados TEXT NOT NULL,
      merkleRoot TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    -- 6. Alertas e Incidentes de Impacto
    CREATE TABLE IF NOT EXISTS impact_incidents (
      id TEXT PRIMARY KEY,
      triggerCode TEXT NOT NULL,
      categoria TEXT NOT NULL,
      severidad TEXT NOT NULL,
      titulo TEXT NOT NULL,
      descripcion TEXT NOT NULL,
      indicadorCodigo TEXT,
      valorActual TEXT,
      umbralDisparo TEXT,
      enteResponsable TEXT,
      destinatariosRaci TEXT,
      canalesNotificados TEXT,
      timestampDisparo TEXT NOT NULL,
      estado TEXT NOT NULL,
      accionRequerida TEXT,
      ackPor TEXT,
      ackTimestamp TEXT,
      timestampResolucion TEXT,
      escalado INTEGER NOT NULL DEFAULT 0
    );

    -- 7. Usuarios Institucionales, Formalización Multi-Dispositivo y Credenciales
    CREATE TABLE IF NOT EXISTS usuarios_institucionales (
      id TEXT PRIMARY KEY,
      cedula TEXT NOT NULL UNIQUE,
      nombre TEXT NOT NULL,
      apellido TEXT NOT NULL,
      email TEXT NOT NULL,
      telefono TEXT NOT NULL,
      telegram TEXT,
      ente_adscrito TEXT NOT NULL,
      cargo TEXT NOT NULL,
      dependencia TEXT NOT NULL,
      rol_sistema TEXT NOT NULL,
      raci_role TEXT NOT NULL,
      estado TEXT NOT NULL DEFAULT 'ACTIVO',
      nivel_acceso TEXT NOT NULL,
      permisos_modulos TEXT NOT NULL,
      estatus_enrolamiento TEXT NOT NULL DEFAULT 'PRECARGADO' CHECK(estatus_enrolamiento IN ('PRECARGADO', 'ENROLADO', 'BLOQUEADO')),
      password_hash TEXT,
      password_salt TEXT,
      bound_device_id TEXT,
      bound_device_nombre TEXT,
      foto_perfil_url TEXT,
      recovery_code TEXT,
      recovery_token_exp INTEGER,
      fecha_enrolamiento TEXT,
      ultimo_acceso TEXT,
      intentos_fallidos INTEGER DEFAULT 0,
      avatar_bg TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    -- Índices para optimizar lecturas concurrentes
    CREATE INDEX IF NOT EXISTS idx_captura_ente ON registros_captura(ente_id);
    CREATE INDEX IF NOT EXISTS idx_captura_corte ON registros_captura(corte_id);
    CREATE INDEX IF NOT EXISTS idx_valores_cod ON valores_indicador(codigo_indicador);
    CREATE INDEX IF NOT EXISTS idx_incident_estado ON impact_incidents(estado);
    CREATE INDEX IF NOT EXISTS idx_usr_cedula ON usuarios_institucionales(cedula);
    CREATE INDEX IF NOT EXISTS idx_usr_enrolamiento ON usuarios_institucionales(estatus_enrolamiento);
  `);

  runMigrations();
}

let transactionDepth = 0;

/**
 * Ejecuta una función dentro de una transacción. Las llamadas anidadas
 * reutilizan la transacción exterior para que la auditoría y el cambio de
 * dominio sean atómicos.
 */
export function withTransaction<T>(fn: () => T): T {
  const isOuter = transactionDepth === 0;
  if (isOuter) db.exec('BEGIN IMMEDIATE');
  transactionDepth += 1;

  try {
    const result = fn();
    transactionDepth -= 1;
    if (isOuter) db.exec('COMMIT');
    return result;
  } catch (error) {
    transactionDepth -= 1;
    if (isOuter) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // SQLite pudo haber cerrado la transacción automáticamente.
      }
    }
    throw error;
  }
}

function hasColumn(table: string, column: string): boolean {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  return rows.some(row => row.name === column);
}

function addColumnIfMissing(table: string, column: string, definition: string): void {
  if (!hasColumn(table, column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

/**
 * Migraciones versionadas de la Fase 1.
 * Idempotentes: se pueden ejecutar sobre bases nuevas o existentes.
 */
export function runMigrations(): void {
  const applied = db.prepare('SELECT version FROM schema_migrations WHERE version = ?')
    .get('001_phase1_sessions_audit_seals');

  if (!applied) {
    withTransaction(() => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS sessions (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          scope TEXT NOT NULL CHECK(scope IN ('session', 'formalization')),
          created_at TEXT NOT NULL,
          expires_at TEXT NOT NULL,
          revoked_at TEXT,
          revoked_reason TEXT,
          last_seen_at TEXT,
          ip TEXT,
          user_agent TEXT
        );

        CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
        CREATE INDEX IF NOT EXISTS idx_sessions_active ON sessions(revoked_at, expires_at);

        CREATE TABLE IF NOT EXISTS audit_events (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          sequence INTEGER NOT NULL UNIQUE,
          event_type TEXT NOT NULL,
          actor_id TEXT,
          actor_role TEXT,
          session_id TEXT,
          entity_type TEXT,
          entity_id TEXT,
          result TEXT NOT NULL,
          payload_json TEXT NOT NULL,
          previous_hash TEXT NOT NULL,
          event_hash TEXT NOT NULL UNIQUE,
          created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_audit_event_type ON audit_events(event_type);
        CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_events(actor_id);
        CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_events(entity_type, entity_id);
      `);

      // Columnas de refrendo encadenado. Los sellos previos quedan como legado
      // (corte_id/sequence/previous_seal_hash NULL) y no se reinterpretan.
      addColumnIfMissing('sellos_criptograficos', 'corte_id', 'INTEGER');
      addColumnIfMissing('sellos_criptograficos', 'sequence', 'INTEGER');
      addColumnIfMissing('sellos_criptograficos', 'previous_seal_hash', 'TEXT');
      addColumnIfMissing('sellos_criptograficos', 'payload_hash', 'TEXT');
      addColumnIfMissing('sellos_criptograficos', 'formato_version', 'TEXT');
      addColumnIfMissing('sellos_criptograficos', 'firmante_id', 'TEXT');
      addColumnIfMissing('sellos_criptograficos', 'kpis_json', 'TEXT');

      db.exec(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_sellos_corte_unique
          ON sellos_criptograficos(corte_id) WHERE corte_id IS NOT NULL;
        CREATE UNIQUE INDEX IF NOT EXISTS idx_sellos_sequence_unique
          ON sellos_criptograficos(sequence) WHERE sequence IS NOT NULL;

        CREATE TRIGGER IF NOT EXISTS prevent_sellos_update
        BEFORE UPDATE ON sellos_criptograficos
        BEGIN
          SELECT RAISE(ABORT, 'Los sellos criptograficos son inmutables.');
        END;

        CREATE TRIGGER IF NOT EXISTS prevent_sellos_delete
        BEFORE DELETE ON sellos_criptograficos
        BEGIN
          SELECT RAISE(ABORT, 'Los sellos criptograficos son inmutables.');
        END;

        CREATE TRIGGER IF NOT EXISTS prevent_audit_update
        BEFORE UPDATE ON audit_events
        BEGIN
          SELECT RAISE(ABORT, 'Los eventos de auditoria son inmutables.');
        END;

        CREATE TRIGGER IF NOT EXISTS prevent_audit_delete
        BEFORE DELETE ON audit_events
        BEGIN
          SELECT RAISE(ABORT, 'Los eventos de auditoria son inmutables.');
        END;
      `);

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)')
        .run('001_phase1_sessions_audit_seals', new Date().toISOString());
    });
  }

  const phase2Applied = db.prepare('SELECT version FROM schema_migrations WHERE version = ?')
    .get('002_phase2_kpi_snapshots_cookie_ready');

  if (!phase2Applied) {
    withTransaction(() => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS kpi_definitions (
          code TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          formula_version TEXT NOT NULL,
          required INTEGER NOT NULL DEFAULT 1,
          active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL
        );
      `);

      const definitions: Array<[string, string]> = [
        ['IEC', 'Índice de Efectividad Comunicacional'],
        ['IRT', 'Índice de Resiliencia Técnica Nacional'],
        ['ICD', 'Índice de Cobertura Digital y Penetración'],
        ['EE', 'Tasa de Engagement Efectivo'],
        ['IBS', 'Índice de Balance de Sentimiento'],
        ['TRMD', 'Tiempo de Respuesta a Desinformación'],
        ['IAAE', 'Índice de Alineación con la Agenda Estratégica'],
        ['IVI', 'Índice de Vulnerabilidad Institucional']
      ];

      const insertKpi = db.prepare(`
        INSERT OR IGNORE INTO kpi_definitions
          (code, name, formula_version, required, active, created_at)
        VALUES (?, ?, 'KPI-V1', 1, 1, ?)
      `);
      const now = new Date().toISOString();
      for (const [code, name] of definitions) {
        insertKpi.run(code, name, now);
      }

      addColumnIfMissing('cortes_semanales', 'kpi_snapshot_json', 'TEXT');
      addColumnIfMissing('cortes_semanales', 'kpi_formula_version', 'TEXT');
      addColumnIfMissing('cortes_semanales', 'capture_count', 'INTEGER');
      addColumnIfMissing('sellos_criptograficos', 'payload_json', 'TEXT');

      db.exec(`
        CREATE TRIGGER IF NOT EXISTS prevent_captura_insert_closed
        BEFORE INSERT ON registros_captura
        WHEN (SELECT estado FROM cortes_semanales WHERE id = NEW.corte_id) <> 'ABIERTO'
        BEGIN
          SELECT RAISE(ABORT, 'No se permiten capturas en un corte cerrado o refrendado.');
        END;

        CREATE TRIGGER IF NOT EXISTS prevent_captura_update_closed
        BEFORE UPDATE ON registros_captura
        WHEN (SELECT estado FROM cortes_semanales WHERE id = OLD.corte_id) <> 'ABIERTO'
        BEGIN
          SELECT RAISE(ABORT, 'No se pueden modificar capturas de un corte cerrado o refrendado.');
        END;

        CREATE TRIGGER IF NOT EXISTS prevent_captura_delete_closed
        BEFORE DELETE ON registros_captura
        WHEN (SELECT estado FROM cortes_semanales WHERE id = OLD.corte_id) <> 'ABIERTO'
        BEGIN
          SELECT RAISE(ABORT, 'No se pueden eliminar capturas de un corte cerrado o refrendado.');
        END;
      `);

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)')
        .run('002_phase2_kpi_snapshots_cookie_ready', new Date().toISOString());
    });
  }

  // Fase 3: retiro de campos de análisis asistido por IA en el estado persistido.
  const phase3Applied = db.prepare('SELECT version FROM schema_migrations WHERE version = ?')
    .get('003_retire_ai_analysis');

  if (!phase3Applied) {
    withTransaction(() => {
      const row = db.prepare('SELECT value FROM system_state WHERE key = ?')
        .get('central_store_state') as { value: string } | undefined;

      if (row?.value) {
        try {
          const store = JSON.parse(row.value);
          const resumen = store?.cLevel?.resumenEjecutivo;
          if (resumen && typeof resumen === 'object') {
            delete resumen.sintesisIA;
            delete resumen.recomendacionPrioritaria;
            db.prepare('UPDATE system_state SET value = ?, updated_at = ? WHERE key = ?')
              .run(JSON.stringify(store), new Date().toISOString(), 'central_store_state');
          }
        } catch {
          // Un estado ilegible se regenera desde DEFAULT_CENTRAL_STORE.
        }
      }

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)')
        .run('003_retire_ai_analysis', new Date().toISOString());
    });
  }

  // Fase 4: invitaciones de un solo uso para formalizar cuentas precargadas.
  const preloadInvitesApplied = db.prepare('SELECT version FROM schema_migrations WHERE version = ?')
    .get('004_preloaded_formalization_invites');

  if (!preloadInvitesApplied) {
    withTransaction(() => {
      addColumnIfMissing('usuarios_institucionales', 'formalization_invite_hash', 'TEXT');
      addColumnIfMissing('usuarios_institucionales', 'formalization_invite_exp', 'INTEGER');
      addColumnIfMissing('usuarios_institucionales', 'formalization_invite_used_at', 'TEXT');

      db.exec(`
        CREATE INDEX IF NOT EXISTS idx_usr_formalization_invite
          ON usuarios_institucionales(formalization_invite_hash);
      `);

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)')
        .run('004_preloaded_formalization_invites', new Date().toISOString());
    });
  }

  // Fase 5: solicitudes públicas de registro para cuentas no precargadas.
  const registrationRequestsApplied = db.prepare('SELECT version FROM schema_migrations WHERE version = ?')
    .get('005_registration_requests');

  if (!registrationRequestsApplied) {
    withTransaction(() => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS solicitudes_registro (
          id TEXT PRIMARY KEY,
          ente_adscrito TEXT NOT NULL,
          nombre TEXT NOT NULL,
          apellido TEXT NOT NULL,
          cedula TEXT NOT NULL,
          email TEXT NOT NULL,
          telefono TEXT NOT NULL,
          cargo TEXT NOT NULL,
          dependencia TEXT NOT NULL,
          estado TEXT NOT NULL DEFAULT 'PENDIENTE'
            CHECK(estado IN ('PENDIENTE', 'APROBADA', 'RECHAZADA')),
          motivo_rechazo TEXT,
          reviewed_by TEXT,
          reviewed_at TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_solicitudes_estado
          ON solicitudes_registro(estado, created_at);
        CREATE INDEX IF NOT EXISTS idx_solicitudes_email
          ON solicitudes_registro(email);
        CREATE INDEX IF NOT EXISTS idx_solicitudes_cedula
          ON solicitudes_registro(cedula);
      `);

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)')
        .run('005_registration_requests', new Date().toISOString());
    });
  }
}

// Inicializar esquema al importar
initDatabaseSchema();
