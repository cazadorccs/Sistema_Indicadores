import crypto from 'node:crypto';
import { db } from '../db/database';

export type SessionScope = 'session' | 'formalization';

export interface SessionRecord {
  id: string;
  user_id: string;
  scope: SessionScope;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
  revoked_reason: string | null;
  last_seen_at: string | null;
  ip: string | null;
  user_agent: string | null;
}

export class SessionService {
  static createSession(params: {
    userId: string;
    scope: SessionScope;
    ttlSeconds: number;
    ip?: string;
    userAgent?: string;
  }): { jti: string; expiresAt: string } {
    const jti = crypto.randomUUID();
    const now = Date.now();
    const createdAt = new Date(now).toISOString();
    const expiresAt = new Date(now + params.ttlSeconds * 1000).toISOString();

    db.prepare(`
      INSERT INTO sessions (id, user_id, scope, created_at, expires_at, ip, user_agent)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      jti,
      params.userId,
      params.scope,
      createdAt,
      expiresAt,
      params.ip || null,
      params.userAgent || null
    );

    return { jti, expiresAt };
  }

  static validateSession(jti: string): { valid: boolean; session?: SessionRecord; error?: string } {
    if (!jti) return { valid: false, error: 'Sesión no identificada.' };

    const session = db.prepare('SELECT * FROM sessions WHERE id = ?').get(jti) as unknown as SessionRecord | undefined;
    if (!session) {
      return { valid: false, error: 'La sesión no existe o fue eliminada.' };
    }

    if (session.revoked_at) {
      return { valid: false, error: 'La sesión fue revocada.' };
    }

    if (new Date(session.expires_at).getTime() <= Date.now()) {
      return { valid: false, error: 'La sesión expiró.' };
    }

    // Actualización acotada para no escribir en cada solicitud.
    const now = new Date();
    const threshold = new Date(now.getTime() - 5 * 60 * 1000).toISOString();
    db.prepare(`
      UPDATE sessions SET last_seen_at = ?
      WHERE id = ? AND (last_seen_at IS NULL OR last_seen_at < ?)
    `).run(now.toISOString(), jti, threshold);

    return { valid: true, session };
  }

  static revokeSession(jti: string, reason: string): boolean {
    const result = db.prepare(`
      UPDATE sessions
      SET revoked_at = COALESCE(revoked_at, ?), revoked_reason = COALESCE(revoked_reason, ?)
      WHERE id = ?
    `).run(new Date().toISOString(), reason, jti);

    return result.changes > 0;
  }

  static revokeAllForUser(userId: string, reason: string): number {
    const result = db.prepare(`
      UPDATE sessions
      SET revoked_at = COALESCE(revoked_at, ?), revoked_reason = COALESCE(revoked_reason, ?)
      WHERE user_id = ? AND revoked_at IS NULL
    `).run(new Date().toISOString(), reason, userId);

    return Number(result.changes);
  }

  static getActiveSessionCount(userId: string): number {
    const row = db.prepare(`
      SELECT COUNT(*) AS count
      FROM sessions
      WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?
    `).get(userId, new Date().toISOString()) as { count: number };

    return row.count;
  }

  static listActiveSessions(userId?: string): Array<{
    id: string;
    user_id: string;
    scope: string;
    created_at: string;
    expires_at: string;
    last_seen_at: string | null;
    ip: string | null;
    user_agent: string | null;
  }> {
    const now = new Date().toISOString();
    if (userId) {
      return db.prepare(`
        SELECT id, user_id, scope, created_at, expires_at, last_seen_at, ip, user_agent
        FROM sessions
        WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?
        ORDER BY created_at DESC
        LIMIT 200
      `).all(userId, now) as any[];
    }

    return db.prepare(`
      SELECT id, user_id, scope, created_at, expires_at, last_seen_at, ip, user_agent
      FROM sessions
      WHERE revoked_at IS NULL AND expires_at > ?
      ORDER BY created_at DESC
      LIMIT 200
    `).all(now) as any[];
  }

  static cleanupExpired(retentionDays = 30): number {
    const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000).toISOString();
    const result = db.prepare(`
      DELETE FROM sessions
      WHERE (expires_at < ?) OR (revoked_at IS NOT NULL AND revoked_at < ?)
    `).run(cutoff, cutoff);

    return Number(result.changes);
  }
}
