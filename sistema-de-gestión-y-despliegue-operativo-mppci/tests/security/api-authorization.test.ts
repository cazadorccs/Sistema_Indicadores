import { test, describe, before, after } from 'node:test';
import assert from 'node:assert';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { app } from '../../backend/app';
import { TokenService } from '../../backend/services/tokenService';
import { SessionService } from '../../backend/services/sessionService';

let server: Server;
let baseUrl = '';

function sessionToken(overrides: Record<string, any> = {}) {
  const sub = overrides.sub || 'USR-001';
  const session = SessionService.createSession({
    userId: sub,
    scope: 'session',
    ttlSeconds: 3600
  });

  return TokenService.generateToken(
    {
      sub: 'USR-001',
      cedula: 'V-90000001',
      nombre: 'Admin',
      apellido: 'Demo',
      enteAdscrito: 'VSCC',
      rolSistema: 'SUPER_ADMIN',
      raciRole: 'AUDITOR_CONTRALOR',
      nivelAcceso: 'ADMIN_TOTAL',
      permisosModulos: [
        'DASHBOARD_EXECUTIVE_CLEVEL',
        'DASHBOARD_CIBERDEFENSA',
        'DASHBOARD_NOC',
        'DASHBOARD_DIGITAL',
        'DASHBOARD_OPERATIVIDAD',
        'GESTION_USUARIOS'
      ],
      estado: 'ACTIVO',
      ...overrides,
      jti: session.jti
    },
    3600,
    'session'
  );
}

describe('Suites de Seguridad: Autorización de endpoints HTTP', () => {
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

  test('La salud permanece pública', async () => {
    const response = await fetch(`${baseUrl}/api/v1/health`);
    assert.strictEqual(response.status, 200);
  });

  test('Un anónimo no puede listar usuarios administrativos', async () => {
    const response = await fetch(`${baseUrl}/api/v1/admin/users`);
    assert.strictEqual(response.status, 401);
  });

  test('Las credenciales históricas por defecto ya no autentican', async () => {
    const response = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'USR-001', password: 'admin123' })
    });
    assert.strictEqual(response.status, 401);
  });

  test('Un anónimo no puede guardar capturas', async () => {
    const response = await fetch(`${baseUrl}/api/v1/captura/guardar`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ semana: 35, ano: 2026, enteId: 'VTV', payload: {} })
    });
    assert.strictEqual(response.status, 401);
  });

  test('Un anónimo no puede refrendar un corte ministerial', async () => {
    const response = await fetch(`${baseUrl}/api/v1/dashboards/c-level/refrendo-ministerial`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ observaciones: 'Intento anónimo' })
    });
    assert.strictEqual(response.status, 401);
  });

  test('Un token de formalización no autoriza operaciones del sistema', async () => {
    const session = SessionService.createSession({
      userId: 'USR-001',
      scope: 'formalization',
      ttlSeconds: 900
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
        permisosModulos: [],
        estado: 'ACTIVO',
        jti: session.jti
      },
      900,
      'formalization'
    );

    const response = await fetch(`${baseUrl}/api/v1/admin/users`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.strictEqual(response.status, 401);
  });

  test('Un operador no puede listar usuarios administrativos', async () => {
    const token = sessionToken({
      sub: 'USR-004',
      rolSistema: 'SALA_OPERATIVA_ENTE',
      raciRole: 'DIRECTOR_OPERACIONES',
      nivelAcceso: 'CAPTURA_EDICION',
      permisosModulos: ['CAPTURA', 'EJE_1_MEDIOS']
    });

    const response = await fetch(`${baseUrl}/api/v1/admin/users`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.strictEqual(response.status, 403);
  });

  test('El administrador recibe usuarios sin hashes, sales ni OTP', async () => {
    const token = sessionToken();
    const response = await fetch(`${baseUrl}/api/v1/admin/users`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.strictEqual(response.status, 200);
    const body = await response.json();
    assert.ok(Array.isArray(body.users));
    for (const user of body.users) {
      assert.strictEqual(user.password_hash, undefined);
      assert.strictEqual(user.password_salt, undefined);
      assert.strictEqual(user.recovery_code, undefined);
      assert.strictEqual(user.recovery_token_exp, undefined);
    }
  });

  test('La recuperación automática no devuelve códigos OTP', async () => {
    const response = await fetch(`${baseUrl}/api/v1/auth/recovery/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cedula: 'V-90000001', emailOrPhone: 'usuario1@example.invalid' })
    });
    assert.strictEqual(response.status, 503);
    const body = await response.json();
    assert.strictEqual(body.recoveryCode, undefined);
    assert.strictEqual(body.recoveryToken, undefined);
  });

  test('Los endpoints de análisis estratégico y contranarrativas fueron retirados', async () => {
    const token = sessionToken();

    for (const path of [
      '/api/v1/intelligence/strategic-analysis',
      '/api/v1/intelligence/counter-narrative',
      '/api/v1/gemini/strategic-analysis',
      '/api/v1/gemini/counter-narrative'
    ]) {
      const response = await fetch(`${baseUrl}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({})
      });
      assert.strictEqual(response.status, 404, `${path} debe responder 404`);
    }
  });

  test('El despacho de notificaciones continúa disponible', async () => {
    const token = sessionToken();
    const response = await fetch(`${baseUrl}/api/v1/notifications/dispatch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        destinatarioEnte: 'VTV',
        destinatarioResponsable: 'Operador',
        correo: 'demo@example.invalid',
        telegram: '@demo',
        canal: 'AMBOS'
      })
    });
    assert.strictEqual(response.status, 200);
  });
});
