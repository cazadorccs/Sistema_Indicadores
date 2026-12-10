import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert';
import { db } from '../../backend/db/database';
import { SqliteStore } from '../../backend/db/sqliteStore';

const EMAIL_DOMAIN = 'registro-test.invalid';

function clean(): void {
  db.prepare(`DELETE FROM usuarios_institucionales WHERE lower(email) LIKE ?`).run(`%@${EMAIL_DOMAIN}`);
  db.prepare(`DELETE FROM solicitudes_registro WHERE lower(email) LIKE ?`).run(`%@${EMAIL_DOMAIN}`);
}

function requestData(suffix: string, overrides: Record<string, string> = {}) {
  return {
    enteAdscrito: 'CEBAC',
    nombre: 'Registro',
    apellido: 'Prueba',
    cedula: `V-3333333${suffix}`,
    email: `registro${suffix}@${EMAIL_DOMAIN}`,
    telefono: `+58 412 33333${suffix}`,
    cargo: 'Enlace Operativo',
    ...overrides
  };
}

beforeEach(() => {
  clean();
  SqliteStore.seedUsuariosIfEmpty();
});

describe('Solicitudes públicas de registro', () => {
  test('Registra una solicitud válida sin crear la cuenta', () => {
    const result = SqliteStore.createRegistrationRequest(requestData('1'));
    assert.strictEqual(result.success, true, result.message);
    assert.ok(result.requestId);

    const request = db.prepare('SELECT * FROM solicitudes_registro WHERE id = ?').get(result.requestId!) as any;
    assert.strictEqual(request.estado, 'PENDIENTE');
    assert.strictEqual(request.ente_adscrito, 'CEBAC');

    const user = db.prepare('SELECT id FROM usuarios_institucionales WHERE email = ?')
      .get(`registro1@${EMAIL_DOMAIN}`);
    assert.strictEqual(user, undefined);
  });

  test('Rechaza entes no habilitados, cédulas inválidas y duplicados', () => {
    const invalidEnte = SqliteStore.createRegistrationRequest(requestData('2', { enteAdscrito: 'ENTE_INEXISTENTE' }));
    assert.strictEqual(invalidEnte.success, false);

    const invalidCedula = SqliteStore.createRegistrationRequest(requestData('3', { cedula: 'ABC' }));
    assert.strictEqual(invalidCedula.success, false);

    const first = SqliteStore.createRegistrationRequest(requestData('4'));
    assert.strictEqual(first.success, true, first.message);

    const duplicateEmail = SqliteStore.createRegistrationRequest(requestData('5', {
      email: `registro4@${EMAIL_DOMAIN}`
    }));
    assert.strictEqual(duplicateEmail.success, false);

    const duplicateCedula = SqliteStore.createRegistrationRequest(requestData('6', {
      cedula: 'V-33333334'
    }));
    assert.strictEqual(duplicateCedula.success, false);
  });

  test('Aprobar crea una cuenta PRECARGADO y una invitación verificable', () => {
    const created = SqliteStore.createRegistrationRequest(requestData('7'));
    assert.strictEqual(created.success, true, created.message);

    const approved = SqliteStore.approveRegistrationRequest(created.requestId!, 'USR-001');
    assert.strictEqual(approved.success, true, approved.message);
    assert.ok(approved.user);
    assert.ok(approved.inviteCode);
    assert.strictEqual(approved.user.estatus_enrolamiento, 'PRECARGADO');
    assert.strictEqual(approved.user.ente_adscrito, 'CEBAC');
    assert.strictEqual(approved.user.cedula, 'V-33333337');

    const request = db.prepare('SELECT * FROM solicitudes_registro WHERE id = ?').get(created.requestId!) as any;
    assert.strictEqual(request.estado, 'APROBADA');
    assert.ok(request.reviewed_at);

    const verify = SqliteStore.verifyFormalizationInvite(approved.user.id, approved.inviteCode!);
    assert.strictEqual(verify.success, true, verify.error);
  });

  test('Una solicitud no se puede aprobar dos veces', () => {
    const created = SqliteStore.createRegistrationRequest(requestData('8'));
    assert.strictEqual(created.success, true, created.message);

    const first = SqliteStore.approveRegistrationRequest(created.requestId!, 'USR-001');
    assert.strictEqual(first.success, true, first.message);

    const second = SqliteStore.approveRegistrationRequest(created.requestId!, 'USR-001');
    assert.strictEqual(second.success, false);
    assert.match(second.message, /revisada/i);
  });

  test('Rechazar deja la solicitud con estado y motivo', () => {
    const created = SqliteStore.createRegistrationRequest(requestData('9'));
    assert.strictEqual(created.success, true, created.message);

    const rejected = SqliteStore.rejectRegistrationRequest(created.requestId!, 'USR-001', 'Datos incompletos');
    assert.strictEqual(rejected.success, true);

    const request = db.prepare('SELECT * FROM solicitudes_registro WHERE id = ?').get(created.requestId!) as any;
    assert.strictEqual(request.estado, 'RECHAZADA');
    assert.strictEqual(request.motivo_rechazo, 'Datos incompletos');
  });

  test('El listado filtra por estado', () => {
    const pending = SqliteStore.createRegistrationRequest(requestData('10'));
    const rejected = SqliteStore.createRegistrationRequest(requestData('11'));
    assert.strictEqual(pending.success, true, pending.message);
    assert.strictEqual(rejected.success, true, rejected.message);

    SqliteStore.rejectRegistrationRequest(rejected.requestId!, 'USR-001', 'No procede');

    const pendingRows = SqliteStore.getRegistrationRequests('PENDIENTE') as any[];
    assert.ok(pendingRows.some(row => row.id === pending.requestId));
    assert.ok(!pendingRows.some(row => row.id === rejected.requestId));
  });
});
