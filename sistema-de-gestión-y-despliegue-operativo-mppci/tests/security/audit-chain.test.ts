import { test, describe } from 'node:test';
import assert from 'node:assert';
import { db } from '../../backend/db/database';
import { AuditService } from '../../backend/services/auditService';

describe('Suites de Seguridad: Auditoría append-only con hash chain', () => {
  test('Los eventos se encadenan y verifican', () => {
    AuditService.logEvent({
      eventType: 'TEST_EVENT_ONE',
      actorId: 'USR-001',
      actorRole: 'SUPER_ADMIN',
      entityType: 'test',
      entityId: '1',
      result: 'SUCCESS',
      details: { value: 1 }
    });

    AuditService.logEvent({
      eventType: 'TEST_EVENT_TWO',
      actorId: 'USR-001',
      actorRole: 'SUPER_ADMIN',
      entityType: 'test',
      entityId: '2',
      result: 'SUCCESS',
      details: { value: 2 }
    });

    const verification = AuditService.verifyChain();
    assert.strictEqual(verification.valid, true, verification.error);
    assert.ok(verification.checked >= 2);

    const { events } = AuditService.listEvents({ eventType: 'TEST_EVENT_TWO' });
    assert.strictEqual(events.length, 1);
    assert.strictEqual(events[0].event_type, 'TEST_EVENT_TWO');
  });

  test('Los eventos no se pueden actualizar ni eliminar', () => {
    const { events } = AuditService.listEvents({ eventType: 'TEST_EVENT_ONE' });
    assert.strictEqual(events.length, 1);

    assert.throws(() => {
      db.prepare('UPDATE audit_events SET result = ? WHERE id = ?').run('FAILURE', events[0].id);
    });

    assert.throws(() => {
      db.prepare('DELETE FROM audit_events WHERE id = ?').run(events[0].id);
    });
  });

  test('Los datos sensibles se redactan', () => {
    AuditService.logEvent({
      eventType: 'TEST_REDACTION',
      actorId: 'USR-001',
      result: 'SUCCESS',
      details: {
        password: 'no-debe-persistirse',
        token: 'no-debe-persistirse',
        safe: 'ok'
      }
    });

    const { events } = AuditService.listEvents({ eventType: 'TEST_REDACTION' });
    assert.strictEqual(events.length, 1);
    assert.ok(!events[0].payload_json.includes('no-debe-persistirse'));
    assert.ok(events[0].payload_json.includes('[REDACTED]'));
  });
});
