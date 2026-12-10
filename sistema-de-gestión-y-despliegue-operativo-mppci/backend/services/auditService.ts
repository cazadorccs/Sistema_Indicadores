import crypto from 'node:crypto';
import { db, withTransaction } from '../db/database';
import { canonicalJson } from '../utils/canonicalJson';

const GENESIS_HASH = '0'.repeat(64);
const SENSITIVE_KEY = /password|token|authorization|secret|otp|recovery|cookie/i;

function sanitize(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(item => sanitize(item));

  const result: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    result[key] = SENSITIVE_KEY.test(key) ? '[REDACTED]' : sanitize(child);
  }
  return result;
}

export interface AuditEventInput {
  eventType: string;
  actorId?: string | null;
  actorRole?: string | null;
  sessionId?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  result: 'SUCCESS' | 'FAILURE' | 'DENIED';
  details?: Record<string, unknown>;
}

export interface AuditEventRecord {
  id: number;
  sequence: number;
  event_type: string;
  actor_id: string | null;
  actor_role: string | null;
  session_id: string | null;
  entity_type: string | null;
  entity_id: string | null;
  result: string;
  payload_json: string;
  previous_hash: string;
  event_hash: string;
  created_at: string;
}

export class AuditService {
  static logEvent(input: AuditEventInput): { sequence: number; eventHash: string } {
    return withTransaction(() => {
      const last = db.prepare(`
        SELECT sequence, event_hash FROM audit_events ORDER BY sequence DESC LIMIT 1
      `).get() as { sequence: number; event_hash: string } | undefined;

      const sequence = (last?.sequence || 0) + 1;
      const previousHash = last?.event_hash || GENESIS_HASH;
      const createdAt = new Date().toISOString();

      const payload = {
        sequence,
        eventType: input.eventType,
        actorId: input.actorId || null,
        actorRole: input.actorRole || null,
        sessionId: input.sessionId || null,
        entityType: input.entityType || null,
        entityId: input.entityId || null,
        result: input.result,
        details: sanitize(input.details || {}),
        createdAt
      };

      const payloadJson = canonicalJson(payload);
      const eventHash = crypto
        .createHash('sha256')
        .update(`${previousHash}|${payloadJson}`)
        .digest('hex')
        .toUpperCase();

      db.prepare(`
        INSERT INTO audit_events (
          sequence, event_type, actor_id, actor_role, session_id,
          entity_type, entity_id, result, payload_json, previous_hash, event_hash, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        sequence,
        input.eventType,
        input.actorId || null,
        input.actorRole || null,
        input.sessionId || null,
        input.entityType || null,
        input.entityId || null,
        input.result,
        payloadJson,
        previousHash,
        eventHash,
        createdAt
      );

      return { sequence, eventHash };
    });
  }

  static listEvents(filters: {
    eventType?: string;
    actorId?: string;
    entityType?: string;
    entityId?: string;
    limit?: number;
    offset?: number;
  } = {}): { total: number; events: AuditEventRecord[] } {
    const where: string[] = [];
    const params: any[] = [];

    if (filters.eventType) {
      where.push('event_type = ?');
      params.push(filters.eventType);
    }
    if (filters.actorId) {
      where.push('actor_id = ?');
      params.push(filters.actorId);
    }
    if (filters.entityType) {
      where.push('entity_type = ?');
      params.push(filters.entityType);
    }
    if (filters.entityId) {
      where.push('entity_id = ?');
      params.push(filters.entityId);
    }

    const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const limit = Math.min(Math.max(Number(filters.limit) || 50, 1), 200);
    const offset = Math.max(Number(filters.offset) || 0, 0);

    const totalRow = db.prepare(`SELECT COUNT(*) AS count FROM audit_events ${whereSql}`)
      .get(...params) as { count: number };

    const events = db.prepare(`
      SELECT * FROM audit_events ${whereSql}
      ORDER BY sequence DESC
      LIMIT ? OFFSET ?
    `).all(...params, limit, offset) as unknown as AuditEventRecord[];

    return { total: totalRow.count, events };
  }

  static verifyChain(): { valid: boolean; checked: number; error?: string } {
    const events = db.prepare('SELECT * FROM audit_events ORDER BY sequence ASC')
      .all() as unknown as AuditEventRecord[];

    let previousHash = GENESIS_HASH;
    for (const event of events) {
      if (event.previous_hash !== previousHash) {
        return { valid: false, checked: event.sequence, error: `Cadena rota en el evento ${event.sequence}.` };
      }

      const expected = crypto
        .createHash('sha256')
        .update(`${event.previous_hash}|${event.payload_json}`)
        .digest('hex')
        .toUpperCase();

      if (expected !== event.event_hash) {
        return { valid: false, checked: event.sequence, error: `Hash inválido en el evento ${event.sequence}.` };
      }

      previousHash = event.event_hash;
    }

    return { valid: true, checked: events.length };
  }

  static getLastHash(): string {
    const row = db.prepare('SELECT event_hash FROM audit_events ORDER BY sequence DESC LIMIT 1')
      .get() as { event_hash: string } | undefined;
    return row?.event_hash || GENESIS_HASH;
  }
}
