import { test, describe, before, after } from 'node:test';
import assert from 'node:assert';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { app } from '../../backend/app';
import { db } from '../../backend/db/database';
import { TokenService } from '../../backend/services/tokenService';
import { SessionService } from '../../backend/services/sessionService';

let server: Server;
let baseUrl = '';

function tokenFor(userId: string): string {
  const row = db.prepare('SELECT * FROM usuarios_institucionales WHERE id = ?').get(userId) as any;
  assert.ok(row, `Usuario ${userId} debe existir`);
  const session = SessionService.createSession({ userId, scope: 'session', ttlSeconds: 3600 });
  return TokenService.generateToken(
    {
      sub: userId,
      cedula: row.cedula,
      nombre: row.nombre,
      apellido: row.apellido,
      enteAdscrito: row.ente_adscrito,
      rolSistema: row.rol_sistema,
      raciRole: row.raci_role,
      nivelAcceso: row.nivel_acceso,
      permisosModulos: JSON.parse(row.permisos_modulos || '[]'),
      estado: 'ACTIVO',
      jti: session.jti
    },
    3600,
    'session'
  );
}

describe('Acceso al portal documental (/docs)', () => {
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

  test('Un anónimo no accede al portal documental (401 con SAMEORIGIN)', async () => {
    const response = await fetch(`${baseUrl}/docs/index.html`);
    assert.strictEqual(response.status, 401);
    assert.strictEqual(response.headers.get('x-frame-options'), 'SAMEORIGIN');
  });

  test('Un usuario no SUPER_ADMIN es rechazado con 403', async () => {
    const response = await fetch(`${baseUrl}/docs/index.html`, {
      headers: { Authorization: `Bearer ${tokenFor('USR-004')}` }
    });
    assert.strictEqual(response.status, 403);
    assert.strictEqual(response.headers.get('x-frame-options'), 'SAMEORIGIN');
  });

  test('El SUPER_ADMIN accede al portal HTML y al índice', async () => {
    const token = tokenFor('USR-001');

    const html = await fetch(`${baseUrl}/docs/index.html`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.strictEqual(html.status, 200);
    const htmlBody = await html.text();
    assert.match(htmlBody, /SGDO-VSCC/);
    assert.strictEqual(html.headers.get('x-frame-options'), 'SAMEORIGIN');

    const md = await fetch(`${baseUrl}/docs/INDICE_DOCUMENTACION.md`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.strictEqual(md.status, 200);
    assert.match(md.headers.get('content-type') || '', /text\/plain/);
    const mdBody = await md.text();
    assert.match(mdBody, /Índice y Gobernanza Documental/);
  });

  test('Un diagrama interactivo se sirve para SUPER_ADMIN', async () => {
    const response = await fetch(`${baseUrl}/docs/diagrams/arquitectura-general.html`, {
      headers: { Authorization: `Bearer ${tokenFor('USR-001')}` }
    });
    assert.strictEqual(response.status, 200);
    const body = await response.text();
    assert.match(body, /Arquitectura General del SGDO-VSCC/);
  });

  test('El visor documental: listado y lectura solo para SUPER_ADMIN', async () => {
    const token = tokenFor('USR-001');

    const anonList = await fetch(`${baseUrl}/api/v1/docs/list`);
    assert.strictEqual(anonList.status, 401);

    const operatorList = await fetch(`${baseUrl}/api/v1/docs/list`, {
      headers: { Authorization: `Bearer ${tokenFor('USR-004')}` }
    });
    assert.strictEqual(operatorList.status, 403);

    const list = await fetch(`${baseUrl}/api/v1/docs/list`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.strictEqual(list.status, 200);
    const listBody = await list.json();
    assert.strictEqual(listBody.success, true);
    assert.ok(Array.isArray(listBody.files));
    assert.ok(listBody.files.some((file: any) => file.path === 'INDICE_DOCUMENTACION.md'));

    const file = await fetch(
      `${baseUrl}/api/v1/docs/file?path=${encodeURIComponent('INDICE_DOCUMENTACION.md')}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    assert.strictEqual(file.status, 200);
    const fileBody = await file.json();
    assert.strictEqual(fileBody.success, true);
    assert.strictEqual(fileBody.kind, 'markdown');
    assert.match(fileBody.content, /Índice y Gobernanza Documental/);
  });

  test('El visor documental rechaza path traversal y extensiones no permitidas', async () => {
    const token = tokenFor('USR-001');

    for (const attempt of [
      '../package.json',
      '..%2Fpackage.json',
      '..%2F..%2F.env',
      'adr/../INDICE_DOCUMENTACION.md',
      'backend/data/sgdo_soberano.db',
      'index.exe'
    ]) {
      const response = await fetch(`${baseUrl}/api/v1/docs/file?path=${attempt}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      assert.ok(
        [400, 404].includes(response.status),
        `Ruta '${attempt}' debe rechazarse (recibió ${response.status})`
      );
    }
  });
});
