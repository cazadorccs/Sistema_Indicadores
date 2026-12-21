import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert';
import { db } from '../../backend/db/database';
import { SqliteStore } from '../../backend/db/sqliteStore';
import { PasswordCryptoService } from '../../backend/services/passwordService';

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
    password: 'ClaveRegistro2026!',
    ...overrides
  };
}

beforeEach(() => {
  clean();
  SqliteStore.seedUsuariosIfEmpty();
});

describe('Solicitudes públicas de registro', () => {
  test('Registra una solicitud válida sin crear la cuenta y guarda la contraseña cifrada', () => {
    const result = SqliteStore.createRegistrationRequest(requestData('1'));
    assert.strictEqual(result.success, true, result.message);
    assert.ok(result.requestId);

    const request = db.prepare('SELECT * FROM solicitudes_registro WHERE id = ?').get(result.requestId!) as any;
    assert.strictEqual(request.estado, 'PENDIENTE');
    assert.strictEqual(request.ente_adscrito, 'CEBAC');
    assert.ok(request.password_hash);
    assert.ok(request.password_salt);
    assert.strictEqual(
      PasswordCryptoService.verifyPassword('ClaveRegistro2026!', request.password_hash, request.password_salt),
      true
    );

    const listed = SqliteStore.getRegistrationRequests('PENDIENTE').find((row: any) => row.id === result.requestId);
    assert.ok(listed);
    assert.strictEqual(listed.password_hash, undefined);
    assert.strictEqual(listed.password_salt, undefined);

    const user = db.prepare('SELECT id FROM usuarios_institucionales WHERE email = ?')
      .get(`registro1@${EMAIL_DOMAIN}`);
    assert.strictEqual(user, undefined);
  });

  test('Rechaza contraseñas ausentes o menores a 10 caracteres', () => {
    assert.strictEqual(
      SqliteStore.createRegistrationRequest(requestData('20', { password: '' })).success,
      false
    );
    assert.strictEqual(
      SqliteStore.createRegistrationRequest(requestData('21', { password: 'corta' })).success,
      false
    );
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

  test('Aprobar crea una cuenta ENROLADO habilitada con la contraseña de la solicitud y sin invitación', () => {
    const created = SqliteStore.createRegistrationRequest(requestData('7'));
    assert.strictEqual(created.success, true, created.message);

    const approved = SqliteStore.approveRegistrationRequest(created.requestId!, 'USR-001');
    assert.strictEqual(approved.success, true, approved.message);
    assert.ok(approved.user);
    assert.strictEqual((approved as any).inviteCode, undefined);
    assert.strictEqual(approved.user.estatus_enrolamiento, 'ENROLADO');
    assert.strictEqual(approved.user.estado, 'ACTIVO');
    assert.strictEqual(approved.user.ente_adscrito, 'CEBAC');
    assert.strictEqual(approved.user.cedula, 'V-33333337');
    assert.strictEqual(approved.user.formalization_invite_hash, null);
    assert.strictEqual(
      PasswordCryptoService.verifyPassword(
        'ClaveRegistro2026!',
        approved.user.password_hash,
        approved.user.password_salt
      ),
      true,
      'La contraseña definida en la solicitud debe autenticar la cuenta aprobada'
    );

    const request = db.prepare('SELECT * FROM solicitudes_registro WHERE id = ?').get(created.requestId!) as any;
    assert.strictEqual(request.estado, 'APROBADA');
    assert.ok(request.reviewed_at);
  });

  test('Una solicitud aprobada puede iniciar sesión sin código de invitación', async () => {
    const created = SqliteStore.createRegistrationRequest(requestData('22'));
    assert.strictEqual(created.success, true, created.message);
    const approved = SqliteStore.approveRegistrationRequest(created.requestId!, 'USR-001');
    assert.strictEqual(approved.success, true, approved.message);

    const { app } = await import('../../backend/app');
    const server = app.listen(0);
    await new Promise<void>(resolve => server.once('listening', () => resolve()));
    try {
      const address = server.address() as import('node:net').AddressInfo;
      const response = await fetch(`http://127.0.0.1:${address.port}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: `registro22@${EMAIL_DOMAIN}`,
          password: 'ClaveRegistro2026!'
        })
      });
      assert.strictEqual(response.status, 200);
      const body = await response.json();
      assert.strictEqual(body.success, true);
      assert.strictEqual(body.requiresFormalization, false);
      assert.strictEqual(body.user.estatusEnrolamiento, 'ENROLADO');
    } finally {
      await new Promise<void>((resolve, reject) => server.close(err => (err ? reject(err) : resolve())));
    }
  });

  test('Una solicitud antigua sin contraseña no puede aprobarse', () => {
    const created = SqliteStore.createRegistrationRequest(requestData('23'));
    assert.strictEqual(created.success, true, created.message);
    db.prepare('UPDATE solicitudes_registro SET password_hash = NULL, password_salt = NULL WHERE id = ?')
      .run(created.requestId!);

    const approved = SqliteStore.approveRegistrationRequest(created.requestId!, 'USR-001');
    assert.strictEqual(approved.success, false);
    assert.match(approved.message, /contraseña/i);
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
