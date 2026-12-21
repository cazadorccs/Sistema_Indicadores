import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { app } from '../../backend/app';
import { db } from '../../backend/db/database';
import { SqliteStore } from '../../backend/db/sqliteStore';
import { PasswordCryptoService } from '../../backend/services/passwordService';
import { TokenService } from '../../backend/services/tokenService';
import { SessionService } from '../../backend/services/sessionService';

const EMAIL_DOMAIN = 'admin-alta-test.invalid';
const PASSWORD = 'Provisional2026!';

let server: Server;
let baseUrl = '';

function userData(suffix: string, overrides: Record<string, any> = {}) {
  return {
    enteAdscrito: 'CEBAC',
    nombre: 'Funcionario',
    apellido: 'Prueba',
    cedula: `V-4444444${suffix}`,
    email: `alta${suffix}@${EMAIL_DOMAIN}`,
    telefono: `+58 412 44444${suffix}`,
    cargo: 'Enlace Operativo',
    rolSistema: 'SALA_OPERATIVA_ENTE',
    raciRole: 'DIRECTOR_OPERACIONES',
    estado: 'ACTIVO',
    nivelAcceso: 'CAPTURA_EDICION',
    permisosModulos: ['CAPTURA', 'EJE_3_GESTION', 'AUDITORIA_RACI'],
    ...overrides
  };
}

function sessionToken(overrides: Record<string, any> = {}) {
  const sub = overrides.sub || 'USR-001';
  const session = SessionService.createSession({
    userId: sub,
    scope: 'session',
    ttlSeconds: 3600
  });

  return TokenService.generateToken(
    {
      sub,
      cedula: 'V-90000001',
      nombre: 'Admin',
      apellido: 'Demo',
      enteAdscrito: 'VSCC',
      rolSistema: 'SUPER_ADMIN',
      raciRole: 'AUDITOR_CONTRALOR',
      nivelAcceso: 'ADMIN_TOTAL',
      permisosModulos: ['GESTION_USUARIOS'],
      estado: 'ACTIVO',
      ...overrides,
      jti: session.jti
    },
    3600,
    'session'
  );
}

function clean(): void {
  db.prepare(`DELETE FROM usuarios_institucionales WHERE lower(email) LIKE ?`).run(`%@${EMAIL_DOMAIN}`);
  db.prepare(`DELETE FROM solicitudes_registro WHERE lower(email) LIKE ?`).run(`%@${EMAIL_DOMAIN}`);
}

beforeEach(() => {
  clean();
  SqliteStore.seedUsuariosIfEmpty();
});

before(async () => {
  server = app.listen(0);
  await new Promise<void>(resolve => server.once('listening', () => resolve()));
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close(err => (err ? reject(err) : resolve()));
  });
});

describe('Alta administrativa directa de funcionarios', () => {
  test('Crea una cuenta PRECARGADO con invitación verificable y sin contraseña por defecto', () => {
    const result = SqliteStore.adminCreatePreloadedUser(userData('1'));
    assert.strictEqual(result.success, true, result.message);
    assert.ok(result.user);
    assert.ok(result.inviteCode);

    const row = db.prepare('SELECT * FROM usuarios_institucionales WHERE id = ?').get(result.user.id) as any;
    assert.strictEqual(row.estatus_enrolamiento, 'PRECARGADO');
    assert.strictEqual(row.estado, 'ACTIVO');
    assert.strictEqual(row.password_hash, null);
    assert.strictEqual(row.password_salt, null);
    assert.strictEqual(row.ente_adscrito, 'CEBAC');
    assert.strictEqual(row.rol_sistema, 'SALA_OPERATIVA_ENTE');
    assert.strictEqual(row.raci_role, 'DIRECTOR_OPERACIONES');
    assert.strictEqual(row.nivel_acceso, 'CAPTURA_EDICION');
    assert.deepStrictEqual(JSON.parse(row.permisos_modulos), [
      'CAPTURA',
      'EJE_3_GESTION',
      'AUDITORIA_RACI'
    ]);

    const verified = SqliteStore.verifyFormalizationInvite(result.user.id, result.inviteCode!);
    assert.strictEqual(verified.success, true, verified.error);
  });

  test('Registra contraseña provisional cifrada con scrypt y conserva la invitación', () => {
    const result = SqliteStore.adminCreatePreloadedUser(
      userData('2', { initialPassword: PASSWORD })
    );
    assert.strictEqual(result.success, true, result.message);

    const row = db.prepare('SELECT * FROM usuarios_institucionales WHERE id = ?').get(result.user.id) as any;
    assert.strictEqual(row.estatus_enrolamiento, 'PRECARGADO');
    assert.notStrictEqual(row.password_hash, null);
    assert.notStrictEqual(row.password_salt, null);
    assert.strictEqual(
      PasswordCryptoService.verifyPassword(PASSWORD, row.password_hash, row.password_salt),
      true,
      'La contraseña provisional debe verificar con scrypt'
    );

    const verified = SqliteStore.verifyFormalizationInvite(result.user.id, result.inviteCode!);
    assert.strictEqual(verified.success, true, verified.error);
  });

  test('Rechaza duplicados, solicitudes pendientes, entes, roles y permisos inválidos', () => {
    const created = SqliteStore.adminCreatePreloadedUser(userData('3'));
    assert.strictEqual(created.success, true, created.message);

    const duplicate = SqliteStore.adminCreatePreloadedUser(userData('3'));
    assert.strictEqual(duplicate.success, false);
    assert.match(duplicate.message, /Ya existe una cuenta/i);

    const pendingRequest = SqliteStore.createRegistrationRequest({
      enteAdscrito: 'CEBAC',
      nombre: 'Solicitud',
      apellido: 'Pendiente',
      cedula: 'V-44444434',
      email: `alta4@${EMAIL_DOMAIN}`,
      telefono: '+58 412 4444444',
      cargo: 'Operador',
      password: 'ClaveSolicitud2026!'
    });
    assert.strictEqual(pendingRequest.success, true, pendingRequest.message);

    const conflict = SqliteStore.adminCreatePreloadedUser(userData('4'));
    assert.strictEqual(conflict.success, false);
    assert.match(conflict.message, /solicitud pendiente/i);

    assert.strictEqual(
      SqliteStore.adminCreatePreloadedUser(userData('5', { enteAdscrito: 'ENTE_INVALIDO' })).success,
      false
    );
    assert.strictEqual(
      SqliteStore.adminCreatePreloadedUser(userData('6', { rolSistema: 'ROL_INVALIDO' })).success,
      false
    );
    assert.strictEqual(
      SqliteStore.adminCreatePreloadedUser(userData('7', { raciRole: 'RACI_INVALIDO' })).success,
      false
    );
    assert.strictEqual(
      SqliteStore.adminCreatePreloadedUser(userData('8', { nivelAcceso: 'ACCESO_INVALIDO' })).success,
      false
    );
    assert.strictEqual(
      SqliteStore.adminCreatePreloadedUser(userData('9', { permisosModulos: ['MODULO_INVALIDO'] })).success,
      false
    );
    assert.strictEqual(
      SqliteStore.adminCreatePreloadedUser(userData('10', { initialPassword: 'corta' })).success,
      false
    );
  });

  test('Permite provisionar entes centrales desde el panel administrativo', () => {
    const result = SqliteStore.adminCreatePreloadedUser(
      userData('11', { enteAdscrito: 'VSCC', rolSistema: 'DIRECTOR_GENERAL' })
    );
    assert.strictEqual(result.success, true, result.message);
    assert.strictEqual(result.user.ente_adscrito, 'VSCC');
    assert.strictEqual(result.user.rol_sistema, 'DIRECTOR_GENERAL');
  });

  test('Un SUPER_ADMIN puede crear otro SUPER_ADMIN y este puede iniciar sesión y crear usuarios', async () => {
    const adminToken = sessionToken();
    const created = await fetch(`${baseUrl}/api/v1/admin/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify(
        userData('14', {
          rolSistema: 'SUPER_ADMIN',
          raciRole: 'AUDITOR_CONTRALOR',
          nivelAcceso: 'ADMIN_TOTAL',
          permisosModulos: ['GESTION_USUARIOS', 'DOCUMENTACION', 'DASHBOARD'],
          initialPassword: PASSWORD
        })
      )
    });
    assert.strictEqual(created.status, 201);
    const createdBody = await created.json();
    assert.strictEqual(createdBody.success, true);
    assert.strictEqual(createdBody.user.rolSistema, 'SUPER_ADMIN');

    const row = db.prepare(
      'SELECT rol_sistema, estado, estatus_enrolamiento FROM usuarios_institucionales WHERE id = ?'
    ).get(createdBody.user.id) as any;
    assert.strictEqual(row.rol_sistema, 'SUPER_ADMIN');
    assert.strictEqual(row.estado, 'ACTIVO');
    assert.strictEqual(row.estatus_enrolamiento, 'PRECARGADO');

    const login = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'alta14@admin-alta-test.invalid',
        password: PASSWORD
      })
    });
    assert.strictEqual(login.status, 200);
    const loginBody = await login.json();
    assert.strictEqual(loginBody.success, true);
    assert.strictEqual(loginBody.requiresFormalization, true);
    assert.strictEqual(loginBody.user.rolSistema, 'SUPER_ADMIN');

    const formalized = await fetch(`${baseUrl}/api/v1/auth/formalize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${loginBody.token}`
      },
      body: JSON.stringify({
        userId: createdBody.user.id,
        password: PASSWORD,
        fotoPerfilUrl: 'data:image/png;base64,AAAA',
        boundDeviceId: 'DEV-NUEVO-ADMIN',
        cedula: 'V-444444414',
        telefono: '+58 412 4444444'
      })
    });
    assert.strictEqual(formalized.status, 200);
    const formalizedBody = await formalized.json();
    assert.strictEqual(formalizedBody.success, true);
    assert.ok(formalizedBody.token, 'La formalización debe emitir una sesión operativa');

    const second = await fetch(`${baseUrl}/api/v1/admin/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${formalizedBody.token}`
      },
      body: JSON.stringify(
        userData('15', {
          rolSistema: 'SUPER_ADMIN',
          raciRole: 'AUDITOR_CONTRALOR',
          nivelAcceso: 'ADMIN_TOTAL',
          permisosModulos: ['GESTION_USUARIOS', 'DOCUMENTACION']
        })
      )
    });
    assert.strictEqual(second.status, 201);
    const secondBody = await second.json();
    assert.strictEqual(secondBody.success, true);
    assert.strictEqual(secondBody.user.rolSistema, 'SUPER_ADMIN');

    const secondRow = db.prepare(
      'SELECT rol_sistema FROM usuarios_institucionales WHERE id = ?'
    ).get(secondBody.user.id) as any;
    assert.strictEqual(secondRow.rol_sistema, 'SUPER_ADMIN');
  });

  test('API: solo SUPER_ADMIN con sesión puede crear funcionarios y audita el alta', async () => {
    const anonymous = await fetch(`${baseUrl}/api/v1/admin/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(userData('12'))
    });
    assert.strictEqual(anonymous.status, 401);

    const operatorToken = sessionToken({
      sub: 'USR-004',
      cedula: 'V-90000004',
      rolSistema: 'SALA_OPERATIVA_ENTE',
      raciRole: 'DIRECTOR_OPERACIONES',
      nivelAcceso: 'CAPTURA_EDICION',
      permisosModulos: ['CAPTURA']
    });
    const forbidden = await fetch(`${baseUrl}/api/v1/admin/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${operatorToken}`
      },
      body: JSON.stringify(userData('12'))
    });
    assert.strictEqual(forbidden.status, 403);

    const adminToken = sessionToken();
    const created = await fetch(`${baseUrl}/api/v1/admin/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify(userData('12', { initialPassword: PASSWORD }))
    });
    assert.strictEqual(created.status, 201);
    const body = await created.json();
    assert.strictEqual(body.success, true);
    assert.strictEqual(body.initialPasswordSet, true);
    assert.ok(body.user.id);
    assert.ok(body.inviteCode);
    assert.strictEqual(body.user.password_hash, undefined);
    assert.strictEqual(body.user.password_salt, undefined);

    const audit = db.prepare(`
      SELECT * FROM audit_events
      WHERE event_type = 'USER_CREATED_BY_ADMIN' AND entity_id = ?
      ORDER BY id DESC LIMIT 1
    `).get(body.user.id) as any;
    assert.ok(audit, 'Debe registrarse auditoría del alta administrativa');

    const duplicate = await fetch(`${baseUrl}/api/v1/admin/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify(userData('12'))
    });
    assert.strictEqual(duplicate.status, 400);

    const weakPassword = await fetch(`${baseUrl}/api/v1/admin/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify(userData('13', { initialPassword: 'corta' }))
    });
    assert.strictEqual(weakPassword.status, 400);
  });
});
