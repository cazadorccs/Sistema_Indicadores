import { test, describe, before, after } from 'node:test';
import assert from 'node:assert';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { app } from '../../backend/app';
import { SqliteStore } from '../../backend/db/sqliteStore';

let server: Server;
let baseUrl = '';

before(async () => {
  SqliteStore.seedUsuariosIfEmpty();
  const formalized = SqliteStore.formalizeUsuario({
    userId: 'USR-001',
    password: 'ClaveSegura2026!',
    fotoPerfilUrl: 'data:image/png;base64,AAAA',
    boundDeviceId: 'DEV-ORIGEN',
    boundDeviceNombre: 'Equipo original'
  });
  assert.strictEqual(formalized.success, true, formalized.message);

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

describe('Login sin bloqueo por dispositivo', () => {
  test('Un usuario ENROLADO inicia sesión desde otro dispositivo o sin identificador de dispositivo', async () => {
    for (const payload of [
      { identifier: 'USR-001', password: 'ClaveSegura2026!', boundDeviceId: 'DEV-OTRO' },
      { identifier: 'USR-001', password: 'ClaveSegura2026!' }
    ]) {
      const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      assert.strictEqual(response.status, 200);
      const body = await response.json();
      assert.strictEqual(body.success, true);
      assert.strictEqual(body.requiresFormalization, false);
      assert.strictEqual(body.user.estatusEnrolamiento, 'ENROLADO');
    }
  });

  test('La contraseña incorrecta sigue siendo rechazada', async () => {
    const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'USR-001',
        password: 'ClaveIncorrecta2026!',
        boundDeviceId: 'DEV-OTRO'
      })
    });
    assert.strictEqual(response.status, 401);
  });
});
