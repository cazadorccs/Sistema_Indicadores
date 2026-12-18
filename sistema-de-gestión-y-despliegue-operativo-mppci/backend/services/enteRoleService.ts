import { db, withTransaction } from '../db/database';
import { AuditService } from './auditService';

/**
 * Roles RACI asignables por ente adscrito.
 *
 * Conviven en un mismo ente varias personas con responsabilidades distintas:
 * - OPERADOR_ENTE                 (R) captura y envía los indicadores.
 * - COORDINADOR_INDICADORES_ENTE  (C/A) revisa, observa y aprueba la carga.
 * - AUTORIDAD_ENTE                (I) consulta resultados consolidados y decide.
 * - AUDITOR_ENTE                  (C/I) fiscaliza trazabilidad e integridad.
 */
export const ENTE_ROLES = [
  'OPERADOR_ENTE',
  'COORDINADOR_INDICADORES_ENTE',
  'AUTORIDAD_ENTE',
  'AUDITOR_ENTE'
] as const;

export type EnteRole = (typeof ENTE_ROLES)[number];

export const ENTE_ROLE_CONFIG: Record<
  EnteRole,
  {
    nombre: string;
    siglas: string;
    raci: 'R' | 'A' | 'C' | 'I';
    raciDetalle: string;
    descripcion: string;
    capacidades: string[];
  }
> = {
  OPERADOR_ENTE: {
    nombre: 'Operador de Captura del Ente',
    siglas: 'OPERADOR_ENTE',
    raci: 'R',
    raciDetalle: 'R - Responsible',
    descripcion: 'Registra y edita los indicadores de su ente y los envía a revisión institucional.',
    capacidades: [
      'Guardar borradores y corregir observaciones de su ente',
      'Enviar la captura semanal a revisión',
      'Consultar el estado y el historial de su captura'
    ]
  },
  COORDINADOR_INDICADORES_ENTE: {
    nombre: 'Coordinador de Indicadores del Ente',
    siglas: 'COORDINADOR_INDICADORES_ENTE',
    raci: 'A',
    raciDetalle: 'C/A - Consulted & Accountable',
    descripcion: 'Valida consistencia, evidencia y completitud; aprueba u observa la captura del ente.',
    capacidades: [
      'Revisar capturas enviadas a revisión de su ente',
      'Aprobar la carga definitiva de indicadores',
      'Observar y devolver la captura con comentarios'
    ]
  },
  AUTORIDAD_ENTE: {
    nombre: 'Máxima Autoridad del Ente',
    siglas: 'AUTORIDAD_ENTE',
    raci: 'I',
    raciDetalle: 'I - Informed / Decisor',
    descripcion: 'Consulta resultados consolidados y el estado de las capturas para tomar decisiones estratégicas.',
    capacidades: [
      'Consultar el estado de las capturas de su ente',
      'Visualizar resultados consolidados aprobados',
      'Dar seguimiento al cumplimiento sin editar indicadores'
    ]
  },
  AUDITOR_ENTE: {
    nombre: 'Auditor del Ente',
    siglas: 'AUDITOR_ENTE',
    raci: 'C',
    raciDetalle: 'C/I - Consulted & Informed',
    descripcion: 'Verifica trazabilidad, historial de estados y cumplimiento del procedimiento de captura.',
    capacidades: [
      'Consultar el historial inmutable de estados',
      'Fiscalizar aprobaciones, observaciones y correcciones',
      'Revisar la trazabilidad de la captura de su ente'
    ]
  }
};

const GLOBAL_READ_ROLES = new Set([
  'SUPER_ADMIN',
  'MINISTRO',
  'VICEMINISTRO',
  'DIRECTOR_GENERAL',
  'AUDITOR_CONTRALOR'
]);

const GLOBAL_CAPTURE_SUPPORT_ROLES = new Set(['SUPER_ADMIN', 'VICEMINISTRO']);

function legacyRoleForSistema(rolSistema: string): EnteRole | null {
  switch (rolSistema) {
    case 'SALA_OPERATIVA_ENTE':
      return 'OPERADOR_ENTE';
    case 'DIRECTOR_GENERAL':
      return 'COORDINADOR_INDICADORES_ENTE';
    case 'ANALISTA_ESTADISTICA':
      return 'AUDITOR_ENTE';
    default:
      return null;
  }
}

export interface EnteAssignmentRecord {
  id: number;
  usuarioId: string;
  enteId: string;
  rolEnte: EnteRole;
  activo: boolean;
  asignadoPor: string | null;
  createdAt: string;
  updatedAt: string;
  nombre?: string;
  apellido?: string;
  cargo?: string;
  email?: string;
  enteAdscrito?: string;
  rolSistema?: string;
}

function mapAssignmentRow(row: any): EnteAssignmentRecord {
  return {
    id: row.id,
    usuarioId: row.usuario_id,
    enteId: row.ente_id,
    rolEnte: row.rol_ente,
    activo: Boolean(row.activo),
    asignadoPor: row.asignado_por,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    nombre: row.nombre,
    apellido: row.apellido,
    cargo: row.cargo,
    email: row.email,
    enteAdscrito: row.ente_adscrito,
    rolSistema: row.rol_sistema
  };
}

export class EnteRoleService {
  static isEnteRole(value: unknown): value is EnteRole {
    return typeof value === 'string' && (ENTE_ROLES as readonly string[]).includes(value);
  }

  /**
   * Asignaciones activas de un usuario, ordenadas por ente.
   */
  static getUserAssignments(userId: string): Array<{
    id: number;
    usuarioId: string;
    enteId: string;
    rolEnte: EnteRole;
  }> {
    if (!userId) return [];
    const rows = db.prepare(`
      SELECT id, usuario_id, ente_id, rol_ente
      FROM usuario_asignaciones_ente
      WHERE usuario_id = ? AND activo = 1
      ORDER BY ente_id ASC, rol_ente ASC
    `).all(userId) as any[];

    return rows.map(row => ({
      id: row.id,
      usuarioId: row.usuario_id,
      enteId: row.ente_id,
      rolEnte: row.rol_ente
    }));
  }

  /**
   * Roles vigentes del usuario en un ente.
   * Si el usuario ya posee asignaciones registradas, la base es la única fuente
   * de verdad (una revocación no se resucita por el rol histórico de sistema).
   */
  static getUserRolesForEnte(userId: string, enteId: string): EnteRole[] {
    if (!userId || !enteId) return [];

    const rows = db.prepare(`
      SELECT ente_id, rol_ente, activo
      FROM usuario_asignaciones_ente
      WHERE usuario_id = ?
    `).all(userId) as Array<{ ente_id: string; rol_ente: EnteRole; activo: number }>;

    if (rows.length > 0) {
      return rows
        .filter(row => row.activo === 1 && row.ente_id === enteId)
        .map(row => row.rol_ente);
    }

    const user = db.prepare(`
      SELECT ente_adscrito, rol_sistema
      FROM usuarios_institucionales
      WHERE id = ?
    `).get(userId) as { ente_adscrito: string; rol_sistema: string } | undefined;

    if (!user || user.ente_adscrito !== enteId) return [];
    const legacy = legacyRoleForSistema(user.rol_sistema);
    return legacy ? [legacy] : [];
  }

  /**
   * Entes sobre los que el usuario posee al menos una asignación activa.
   * Si no tiene asignaciones registradas, aplica la pertenencia histórica.
   */
  static getUserEnteIds(userId: string): string[] {
    if (!userId) return [];
    const rows = db.prepare(`
      SELECT DISTINCT ente_id, activo
      FROM usuario_asignaciones_ente
      WHERE usuario_id = ?
    `).all(userId) as Array<{ ente_id: string; activo: number }>;

    if (rows.length > 0) {
      return rows.filter(row => row.activo === 1).map(row => row.ente_id);
    }

    const user = db.prepare('SELECT ente_adscrito FROM usuarios_institucionales WHERE id = ?')
      .get(userId) as { ente_adscrito: string } | undefined;
    return user?.ente_adscrito ? [user.ente_adscrito] : [];
  }

  static hasRoleInEnte(userId: string, enteId: string, role: EnteRole): boolean {
    return this.getUserRolesForEnte(userId, enteId).includes(role);
  }

  /**
   * Autorización de captura para un ente: el operador del ente o los perfiles
   * globales de apoyo operativo. El coordinador no captura por defecto para
   * preservar la separación de funciones.
   */
  static canCaptureEnte(userId: string, enteId: string): { allowed: boolean; roles: EnteRole[] } {
    const roles = this.getUserRolesForEnte(userId, enteId);
    if (roles.includes('OPERADOR_ENTE')) {
      return { allowed: true, roles };
    }

    const user = db.prepare('SELECT rol_sistema FROM usuarios_institucionales WHERE id = ?')
      .get(userId) as { rol_sistema: string } | undefined;

    if (user && GLOBAL_CAPTURE_SUPPORT_ROLES.has(user.rol_sistema)) {
      return { allowed: true, roles };
    }

    return { allowed: false, roles };
  }

  static canReviewEnte(userId: string, enteId: string): boolean {
    return this.hasRoleInEnte(userId, enteId, 'COORDINADOR_INDICADORES_ENTE');
  }

  static canReadEnteWorkflow(
    userId: string,
    enteId: string,
    rolSistema?: string
  ): boolean {
    if (rolSistema && GLOBAL_READ_ROLES.has(rolSistema)) return true;
    return this.getUserRolesForEnte(userId, enteId).length > 0;
  }

  static listAssignments(enteId?: string): EnteAssignmentRecord[] {
    const baseSql = `
      SELECT a.id, a.usuario_id, a.ente_id, a.rol_ente, a.activo,
             a.asignado_por, a.created_at, a.updated_at,
             u.nombre, u.apellido, u.cargo, u.email,
             u.ente_adscrito, u.rol_sistema
      FROM usuario_asignaciones_ente a
      JOIN usuarios_institucionales u ON u.id = a.usuario_id
      WHERE a.activo = 1
    `;
    const rows = enteId
      ? db.prepare(`${baseSql} AND a.ente_id = ? ORDER BY a.ente_id ASC, u.apellido ASC, a.rol_ente ASC`).all(enteId)
      : db.prepare(`${baseSql} ORDER BY a.ente_id ASC, u.apellido ASC, a.rol_ente ASC`).all();

    return (rows as any[]).map(mapAssignmentRow);
  }

  static assignRole(params: {
    userId: string;
    enteId: string;
    rolEnte: string;
    actorId?: string;
    actorRole?: string;
    sessionId?: string;
  }): { success: boolean; message: string } {
    const userId = String(params.userId || '').trim();
    const enteId = String(params.enteId || '').trim();
    const rolEnte = String(params.rolEnte || '').trim();

    if (!userId || !enteId || !rolEnte) {
      return { success: false, message: 'Se requieren userId, enteId y rolEnte.' };
    }

    if (!this.isEnteRole(rolEnte)) {
      return {
        success: false,
        message: `Rol de ente inválido. Valores permitidos: ${ENTE_ROLES.join(', ')}.`
      };
    }

    const user = db.prepare('SELECT id FROM usuarios_institucionales WHERE id = ?').get(userId);
    if (!user) {
      return { success: false, message: 'El usuario indicado no existe.' };
    }

    const now = new Date().toISOString();
    withTransaction(() => {
      db.prepare(`
        INSERT INTO usuario_asignaciones_ente
          (usuario_id, ente_id, rol_ente, activo, asignado_por, created_at, updated_at)
        VALUES (?, ?, ?, 1, ?, ?, ?)
        ON CONFLICT(usuario_id, ente_id, rol_ente) DO UPDATE SET
          activo = 1,
          asignado_por = excluded.asignado_por,
          updated_at = excluded.updated_at
      `).run(userId, enteId, rolEnte, params.actorId || 'SYSTEM', now, now);

      AuditService.logEvent({
        eventType: 'ENTE_ROLE_ASSIGNED',
        actorId: params.actorId,
        actorRole: params.actorRole,
        sessionId: params.sessionId,
        entityType: 'usuario_asignacion_ente',
        entityId: `${userId}@${enteId}`,
        result: 'SUCCESS',
        details: { enteId, rolEnte }
      });
    });

    return {
      success: true,
      message: `Rol ${rolEnte} asignado al usuario ${userId} en el ente ${enteId}.`
    };
  }

  static revokeRole(params: {
    userId: string;
    enteId: string;
    rolEnte: string;
    actorId?: string;
    actorRole?: string;
    sessionId?: string;
  }): { success: boolean; message: string } {
    const userId = String(params.userId || '').trim();
    const enteId = String(params.enteId || '').trim();
    const rolEnte = String(params.rolEnte || '').trim();

    if (!userId || !enteId || !rolEnte) {
      return { success: false, message: 'Se requieren userId, enteId y rolEnte.' };
    }

    const now = new Date().toISOString();
    const info = db.prepare(`
      UPDATE usuario_asignaciones_ente
      SET activo = 0, updated_at = ?
      WHERE usuario_id = ? AND ente_id = ? AND rol_ente = ? AND activo = 1
    `).run(now, userId, enteId, rolEnte);

    if (!info.changes) {
      return { success: false, message: 'La asignación no existe o ya estaba revocada.' };
    }

    AuditService.logEvent({
      eventType: 'ENTE_ROLE_REVOKED',
      actorId: params.actorId,
      actorRole: params.actorRole,
      sessionId: params.sessionId,
      entityType: 'usuario_asignacion_ente',
      entityId: `${userId}@${enteId}`,
      result: 'SUCCESS',
      details: { enteId, rolEnte }
    });

    return {
      success: true,
      message: `Rol ${rolEnte} revocado al usuario ${userId} en el ente ${enteId}.`
    };
  }
}
