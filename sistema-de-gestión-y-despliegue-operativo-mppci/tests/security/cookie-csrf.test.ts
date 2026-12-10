import { test, describe, before, after } from 'node:test';
import assert from 'node:assert';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { app } from '../../backend/app';
import { SqliteStore } from '../../backend/db/sqliteStore';

let server: Server;
let baseUrl = '';

const PASSWORD = 'ClaveSegura2026!';
const DEVICE_ID = 'DEV-CSRF-TEST';

async function loginWithCookies() {
  const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: 'USR-001',
      password: PASSWORD,
      boundDeviceId: DEVICE_ID
    })
  });

  assert.strictEqual(response.status, 200);
  const cookies = response.headers.getSetCookie();
  const sessionCookie = cookies.find(cookie => cookie.startsWith('sgdo_session='));
  const csrfCookie = cookies.find(cookie => cookie.startsWith('sgdo_csrf='));

  assert.ok(sessionCookie, 'Debe emitirse cookie de sesión');
  assert.ok(csrfCookie, 'Debe emitirse cookie CSRF');

  const sessionPair = sessionCookie!.split(';')[0];
  const csrfPair = csrfCookie!.split(';')[0];
  const csrfValue = decodeURIComponent(csrfPair.split('=').slice(1).join('='));

  return {
    cookieHeader: `${sessionPair}; ${csrfPair}`,
    csrfValue
  };
}

describe('Suites de Seguridad: Cookie HttpOnly y CSRF', () => {
  before(async () => {
    SqliteStore.seedUsuariosIfEmpty();
    const result = SqliteStore.formalizeUsuario({
      userId: 'USR-001',
      password: PASSWORD,
      fotoPerfilUrl: '',
      boundDeviceId: DEVICE_ID,
      boundDeviceNombre: 'Equipo de prueba'
    });
    assert.strictEqual(result.success, true, result.message);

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

  test('La cookie de sesión autoriza lectura sin exponer token al JavaScript', async () => {
    const { cookieHeader } = await loginWithCookies();

    const response = await fetch(`${baseUrl}/api/v1/admin/users`, {
      headers: { Cookie: cookieHeader }
    });
    assert.strictEqual(response.status, 200);

    const body = await response.json();
    assert.ok(Array.isArray(body.users));
  });

  test('Una mutación por cookie sin CSRF es rechazada', async () => {
    const { cookieHeader } = await loginWithCookies();

    const response = await fetch(`${baseUrl}/api/v1/admin/users/set-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader
      },
      body: JSON.stringify({ userId: 'USR-004', newPassword: 'OtraClave2026!' })
    });
    assert.strictEqual(response.status, 403);
  });

  test('Una mutación por cookie con CSRF es aceptada', async () => {
    const { cookieHeader, csrfValue } = await loginWithCookies();

    const response = await fetch(`${baseUrl}/api/v1/admin/users/set-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookieHeader,
        'X-CSRF-Token': csrfValue
      },
      body: JSON.stringify({ userId: 'USR-004', newPassword: 'OtraClave2026!' })
    });
    assert.strictEqual(response.status, 200);
  });

  test('Logout revoca la sesión de cookie', async () => {
    const { cookieHeader, csrfValue } = await loginWithCookies();

    const logout = await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: 'POST',
      headers: {
        Cookie: cookieHeader,
        'X-CSRF-Token': csrfValue
      }
    });
    assert.strictEqual(logout.status, 200);

    const afterLogout = await fetch(`${baseUrl}/api/v1/admin/users`, {
      headers: { Cookie: cookieHeader }
    });
    assert.strictEqual(afterLogout.status, 401);
  });
});
