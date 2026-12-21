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

  // Fase 6: estructura RACI multi-usuario por ente y flujo de aprobación de capturas.
  const raciEnteWorkflowApplied = db.prepare('SELECT version FROM schema_migrations WHERE version = ?')
    .get('006_raci_ente_capture_workflow');

  if (!raciEnteWorkflowApplied) {
    withTransaction(() => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS usuario_asignaciones_ente (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          usuario_id TEXT NOT NULL REFERENCES usuarios_institucionales(id) ON DELETE CASCADE,
          ente_id TEXT NOT NULL,
          rol_ente TEXT NOT NULL CHECK(rol_ente IN (
            'OPERADOR_ENTE',
            'COORDINADOR_INDICADORES_ENTE',
            'AUTORIDAD_ENTE',
            'AUDITOR_ENTE'
          )),
          activo INTEGER NOT NULL DEFAULT 1,
          asignado_por TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE(usuario_id, ente_id, rol_ente)
        );

        CREATE INDEX IF NOT EXISTS idx_asig_ente ON usuario_asignaciones_ente(ente_id, rol_ente, activo);
        CREATE INDEX IF NOT EXISTS idx_asig_usuario ON usuario_asignaciones_ente(usuario_id, activo);

        CREATE TABLE IF NOT EXISTS captura_historial_estados (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          captura_id TEXT NOT NULL,
          estado_anterior TEXT,
          estado_nuevo TEXT NOT NULL,
          actor_id TEXT NOT NULL,
          actor_role TEXT,
          comentario TEXT,
          created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_captura_hist_captura ON captura_historial_estados(captura_id, id);

        CREATE TRIGGER IF NOT EXISTS prevent_captura_hist_update
        BEFORE UPDATE ON captura_historial_estados
        BEGIN
          SELECT RAISE(ABORT, 'El historial de estados de captura es inmutable.');
        END;

        CREATE TRIGGER IF NOT EXISTS prevent_captura_hist_delete
        BEFORE DELETE ON captura_historial_estados
        BEGIN
          SELECT RAISE(ABORT, 'El historial de estados de captura es inmutable.');
        END;
      `);

      addColumnIfMissing('registros_captura', 'estado', "TEXT NOT NULL DEFAULT 'BORRADOR'");
      addColumnIfMissing('registros_captura', 'enviado_por', 'TEXT');
      addColumnIfMissing('registros_captura', 'enviado_at', 'TEXT');
      addColumnIfMissing('registros_captura', 'revisado_por', 'TEXT');
      addColumnIfMissing('registros_captura', 'revisado_at', 'TEXT');
      addColumnIfMissing('registros_captura', 'observaciones', 'TEXT');
      addColumnIfMissing('registros_captura', 'aprobado_por', 'TEXT');
      addColumnIfMissing('registros_captura', 'aprobado_at', 'TEXT');
      addColumnIfMissing('registros_captura', 'version', 'INTEGER NOT NULL DEFAULT 1');

      db.exec(`
        CREATE TRIGGER IF NOT EXISTS prevent_captura_update_aprobada
        BEFORE UPDATE ON registros_captura
        WHEN OLD.estado = 'APROBADO'
        BEGIN
          SELECT RAISE(ABORT, 'La captura aprobada fue cargada definitivamente y no puede modificarse.');
        END;

        CREATE TRIGGER IF NOT EXISTS prevent_captura_delete_aprobada
        BEFORE DELETE ON registros_captura
        WHEN OLD.estado = 'APROBADO'
        BEGIN
          SELECT RAISE(ABORT, 'La captura aprobada fue cargada definitivamente y no puede eliminarse.');
        END;

        CREATE TRIGGER IF NOT EXISTS prevent_captura_payload_en_revision
        BEFORE UPDATE ON registros_captura
        WHEN OLD.estado = 'EN_REVISION'
          AND (NEW.payload_json <> OLD.payload_json OR NEW.audit_hash <> OLD.audit_hash)
        BEGIN
          SELECT RAISE(ABORT, 'La captura está en revisión y no admite edición de datos.');
        END;

        CREATE TRIGGER IF NOT EXISTS prevent_valores_insert_locked
        BEFORE INSERT ON valores_indicador
        WHEN (SELECT estado FROM registros_captura WHERE id = NEW.captura_id)
          NOT IN ('BORRADOR', 'CORREGIDO', 'OBSERVADO')
        BEGIN
          SELECT RAISE(ABORT, 'No se pueden agregar indicadores a una captura en revisión o aprobada.');
        END;

        CREATE TRIGGER IF NOT EXISTS prevent_valores_update_locked
        BEFORE UPDATE ON valores_indicador
        WHEN (SELECT estado FROM registros_captura WHERE id = OLD.captura_id)
          NOT IN ('BORRADOR', 'CORREGIDO', 'OBSERVADO')
        BEGIN
          SELECT RAISE(ABORT, 'No se pueden modificar indicadores de una captura en revisión o aprobada.');
        END;

        CREATE TRIGGER IF NOT EXISTS prevent_valores_delete_locked
        BEFORE DELETE ON valores_indicador
        WHEN (SELECT estado FROM registros_captura WHERE id = OLD.captura_id)
          NOT IN ('BORRADOR', 'CORREGIDO', 'OBSERVADO')
        BEGIN
          SELECT RAISE(ABORT, 'No se pueden eliminar indicadores de una captura en revisión o aprobada.');
        END;
      `);

      // Registro inicial en el historial para capturas heredadas de fases previas.
      db.exec(`
        INSERT INTO captura_historial_estados
          (captura_id, estado_anterior, estado_nuevo, actor_id, actor_role, comentario, created_at)
        SELECT id, NULL, 'BORRADOR', usuario_id, 'MIGRACION_006',
               'Captura heredada de fase previa; pendiente de envío a revisión.',
               strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
        FROM registros_captura
        WHERE id NOT IN (SELECT DISTINCT captura_id FROM captura_historial_estados);
      `);

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)')
        .run('006_raci_ente_capture_workflow', new Date().toISOString());
    });
  }

  // Fase 7: capturas diarias/mensuales directas y consolidado mensual de solo lectura.
  const periodicidadApplied = db.prepare('SELECT version FROM schema_migrations WHERE version = ?')
    .get('007_periodicidad_y_consolidado_mensual');

  if (!periodicidadApplied) {
    withTransaction(() => {
      db.exec(`
        CREATE TABLE IF NOT EXISTS periodos_captura (
          id TEXT PRIMARY KEY,
          tipo TEXT NOT NULL CHECK(tipo IN ('DIARIA', 'SEMANAL', 'MENSUAL_DIRECTA')),
          ano INTEGER NOT NULL,
          mes INTEGER,
          semana INTEGER,
          fecha_referencia TEXT NOT NULL,
          periodo_desde TEXT NOT NULL,
          periodo_hasta TEXT NOT NULL,
          fecha_limite TEXT NOT NULL,
          created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_periodos_tipo_fecha
          ON periodos_captura(tipo, fecha_referencia);

        CREATE TABLE IF NOT EXISTS registros_captura_periodica (
          id TEXT PRIMARY KEY,
          tipo_periodo TEXT NOT NULL CHECK(tipo_periodo IN ('DIARIA', 'MENSUAL_DIRECTA')),
          periodo_id TEXT NOT NULL,
          ente_id TEXT NOT NULL,
          fecha_referencia TEXT NOT NULL,
          periodo_desde TEXT NOT NULL,
          periodo_hasta TEXT NOT NULL,
          usuario_id TEXT NOT NULL,
          idempotency_key TEXT NOT NULL UNIQUE,
          audit_hash TEXT NOT NULL,
          payload_json TEXT NOT NULL,
          estado TEXT NOT NULL DEFAULT 'BORRADOR',
          version INTEGER NOT NULL DEFAULT 1,
          enviado_por TEXT,
          enviado_at TEXT,
          revisado_por TEXT,
          revisado_at TEXT,
          observaciones TEXT,
          aprobado_por TEXT,
          aprobado_at TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(tipo_periodo, fecha_referencia, ente_id)
        );

        CREATE INDEX IF NOT EXISTS idx_captura_periodica_ente
          ON registros_captura_periodica(ente_id, tipo_periodo, fecha_referencia);
        CREATE INDEX IF NOT EXISTS idx_captura_periodica_estado
          ON registros_captura_periodica(estado);

        CREATE TABLE IF NOT EXISTS valores_indicador_periodica (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          captura_id TEXT NOT NULL REFERENCES registros_captura_periodica(id) ON DELETE CASCADE,
          codigo_indicador TEXT NOT NULL,
          valor_calculado REAL NOT NULL,
          variables_json TEXT NOT NULL,
          estatus_evaluacion TEXT NOT NULL CHECK(estatus_evaluacion IN ('OPTIMO', 'ALERTA', 'CRITICO')),
          UNIQUE(captura_id, codigo_indicador)
        );

        CREATE TABLE IF NOT EXISTS consolidados_mensuales (
          id TEXT PRIMARY KEY,
          ente_id TEXT NOT NULL,
          ano INTEGER NOT NULL,
          mes INTEGER NOT NULL CHECK(mes BETWEEN 1 AND 12),
          estado TEXT NOT NULL DEFAULT 'GENERADO' CHECK(estado IN ('GENERADO', 'APROBADO')),
          formula_version TEXT NOT NULL,
          payload_json TEXT NOT NULL,
          advertencias_json TEXT NOT NULL,
          semanas_fuente_json TEXT NOT NULL,
          fuentes_hash TEXT NOT NULL,
          hash_sha256 TEXT NOT NULL,
          generado_por TEXT NOT NULL,
          generado_at TEXT NOT NULL,
          aprobado_por TEXT,
          aprobado_at TEXT,
          version INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          UNIQUE(ente_id, ano, mes)
        );

        CREATE INDEX IF NOT EXISTS idx_consolidados_periodo
          ON consolidados_mensuales(ano, mes, ente_id);

        CREATE TABLE IF NOT EXISTS consolidado_fuentes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          consolidado_id TEXT NOT NULL,
          tipo_fuente TEXT NOT NULL CHECK(tipo_fuente IN ('SEMANAL', 'DIARIA', 'MENSUAL_DIRECTA')),
          captura_id TEXT NOT NULL,
          ente_id TEXT NOT NULL,
          fecha_referencia TEXT,
          semana INTEGER,
          ano INTEGER,
          estado_captura TEXT NOT NULL,
          hash_captura TEXT NOT NULL,
          created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_consolidado_fuentes_id
          ON consolidado_fuentes(consolidado_id);

        CREATE TRIGGER IF NOT EXISTS prevent_periodica_update_aprobada
        BEFORE UPDATE ON registros_captura_periodica
        WHEN OLD.estado = 'APROBADO'
        BEGIN
          SELECT RAISE(ABORT, 'La captura periódica aprobada fue cargada definitivamente y no puede modificarse.');
        END;

        CREATE TRIGGER IF NOT EXISTS prevent_periodica_delete_aprobada
        BEFORE DELETE ON registros_captura_periodica
        WHEN OLD.estado = 'APROBADO'
        BEGIN
          SELECT RAISE(ABORT, 'La captura periódica aprobada fue cargada definitivamente y no puede eliminarse.');
        END;

        CREATE TRIGGER IF NOT EXISTS prevent_periodica_payload_en_revision
        BEFORE UPDATE ON registros_captura_periodica
        WHEN OLD.estado = 'EN_REVISION'
          AND (NEW.payload_json <> OLD.payload_json OR NEW.audit_hash <> OLD.audit_hash)
        BEGIN
          SELECT RAISE(ABORT, 'La captura periódica está en revisión y no admite edición de datos.');
        END;

        CREATE TRIGGER IF NOT EXISTS prevent_valores_periodica_insert_locked
        BEFORE INSERT ON valores_indicador_periodica
        WHEN (SELECT estado FROM registros_captura_periodica WHERE id = NEW.captura_id)
          NOT IN ('BORRADOR', 'CORREGIDO', 'OBSERVADO')
        BEGIN
          SELECT RAISE(ABORT, 'No se pueden agregar indicadores a una captura periódica en revisión o aprobada.');
        END;

        CREATE TRIGGER IF NOT EXISTS prevent_valores_periodica_update_locked
        BEFORE UPDATE ON valores_indicador_periodica
        WHEN (SELECT estado FROM registros_captura_periodica WHERE id = OLD.captura_id)
          NOT IN ('BORRADOR', 'CORREGIDO', 'OBSERVADO')
        BEGIN
          SELECT RAISE(ABORT, 'No se pueden modificar indicadores de una captura periódica en revisión o aprobada.');
        END;

        CREATE TRIGGER IF NOT EXISTS prevent_valores_periodica_delete_locked
        BEFORE DELETE ON valores_indicador_periodica
        WHEN (SELECT estado FROM registros_captura_periodica WHERE id = OLD.captura_id)
          NOT IN ('BORRADOR', 'CORREGIDO', 'OBSERVADO')
        BEGIN
          SELECT RAISE(ABORT, 'No se pueden eliminar indicadores de una captura periódica en revisión o aprobada.');
        END;

        CREATE TRIGGER IF NOT EXISTS prevent_consolidado_update_aprobado
        BEFORE UPDATE ON consolidados_mensuales
        WHEN OLD.estado = 'APROBADO'
        BEGIN
          SELECT RAISE(ABORT, 'El consolidado mensual aprobado es inmutable.');
        END;

        CREATE TRIGGER IF NOT EXISTS prevent_consolidado_delete_aprobado
        BEFORE DELETE ON consolidados_mensuales
        WHEN OLD.estado = 'APROBADO'
        BEGIN
          SELECT RAISE(ABORT, 'El consolidado mensual aprobado es inmutable.');
        END;
      `);

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)')
        .run('007_periodicidad_y_consolidado_mensual', new Date().toISOString());
    });
  }

  // Fase 8: contraseña definida en la solicitud pública de registro.
  // Las solicitudes aprobadas crean cuentas ENROLADO sin invitación de formalización.
  const registrationPasswordsApplied = db.prepare('SELECT version FROM schema_migrations WHERE version = ?')
    .get('008_registration_request_passwords');

  if (!registrationPasswordsApplied) {
    withTransaction(() => {
      addColumnIfMissing('solicitudes_registro', 'password_hash', 'TEXT');
      addColumnIfMissing('solicitudes_registro', 'password_salt', 'TEXT');

      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)')
        .run('008_registration_request_passwords', new Date().toISOString());
    });
  }

  // La asignación heredada es idempotente: también se ejecuta al sembrar usuarios.
  backfillLegacyEnteAssignments();
}

/**
 * Traduce los roles de sistema históricos a asignaciones RACI por ente.
 * INSERT OR IGNORE respeta revocaciones explícitas (activo = 0) ya existentes.
 */
export function backfillLegacyEnteAssignments(): void {
  const now = new Date().toISOString();
  const mappings: Array<[string, string]> = [
    ['SALA_OPERATIVA_ENTE', 'OPERADOR_ENTE'],
    ['DIRECTOR_GENERAL', 'COORDINADOR_INDICADORES_ENTE'],
    ['ANALISTA_ESTADISTICA', 'AUDITOR_ENTE']
  ];

  try {
    const insert = db.prepare(`
      INSERT OR IGNORE INTO usuario_asignaciones_ente
        (usuario_id, ente_id, rol_ente, activo, asignado_por, created_at, updated_at)
      SELECT id, ente_adscrito, ?, 1, 'MIGRACION_006', ?, ?
      FROM usuarios_institucionales
      WHERE rol_sistema = ?
        AND ente_adscrito IS NOT NULL
        AND trim(ente_adscrito) <> ''
    `);
    for (const [rolSistema, rolEnte] of mappings) {
      insert.run(rolEnte, now, now, rolSistema);
    }
  } catch {
    // Una base en proceso de migración puede no tener aún la tabla de asignaciones.
  }
}

// Inicializar esquema al importar
initDatabaseSchema();
