import { test, describe, before, after } from 'node:test';
import assert from 'node:assert';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { app } from '../../backend/app';
import { TokenService } from '../../backend/services/tokenService';
import { SessionService } from '../../backend/services/sessionService';

let server: Server;
let baseUrl = '';

function createAdminToken() {
  const session = SessionService.createSession({
    userId: 'USR-001',
    scope: 'session',
    ttlSeconds: 3600
  });

  const token = TokenService.generateToken(
    {
      sub: 'USR-001',
      cedula: 'V-90000001',
      nombre: 'Admin',
      apellido: 'Demo',
      enteAdscrito: 'VSCC',
      rolSistema: 'SUPER_ADMIN',
      raciRole: 'AUDITOR_CONTRALOR',
      nivelAcceso: 'ADMIN_TOTAL',
      permisosModulos: ['GESTION_USUARIOS'],
      estado: 'ACTIVO',
      jti: session.jti
    },
    3600,
    'session'
  );

  return { token, jti: session.jti };
}

describe('Suites de Seguridad: Revocación de sesiones', () => {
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

  test('Una sesión revocada deja de autorizar el acceso', async () => {
    const { token, jti } = createAdminToken();

    const beforeRevoke = await fetch(`${baseUrl}/api/v1/admin/users`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.strictEqual(beforeRevoke.status, 200);

    assert.strictEqual(SessionService.revokeSession(jti, 'test'), true);

    const afterRevoke = await fetch(`${baseUrl}/api/v1/admin/users`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.strictEqual(afterRevoke.status, 401);
  });

  test('Logout revoca la sesión activa', async () => {
    const { token } = createAdminToken();

    const logout = await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.strictEqual(logout.status, 200);

    const afterLogout = await fetch(`${baseUrl}/api/v1/admin/users`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.strictEqual(afterLogout.status, 401);
  });

  test('Revocar todas las sesiones de un usuario invalida sus tokens activos', async () => {
    const first = createAdminToken();
    const second = createAdminToken();

    assert.strictEqual(SessionService.revokeAllForUser('USR-001', 'password_changed'), 2);

    for (const token of [first.token, second.token]) {
      const response = await fetch(`${baseUrl}/api/v1/admin/users`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      assert.strictEqual(response.status, 401);
    }
  });
});
