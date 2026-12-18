import { test, describe, before, after } from 'node:test';
import assert from 'node:assert';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { app } from '../../backend/app';
import { db } from '../../backend/db/database';
import { TokenService } from '../../backend/services/tokenService';
import { SessionService } from '../../backend/services/sessionService';
import { EnteRoleService } from '../../backend/services/enteRoleService';

let server: Server;
let baseUrl = '';

const ENTE_A = 'ENTE_WF_ALFA';
const ENTE_B = 'ENTE_WF_BETA';

function tokenFor(userId: string, overrides: Record<string, any> = {}): string {
  const row = db.prepare('SELECT * FROM usuarios_institucionales WHERE id = ?').get(userId) as any;
  assert.ok(row, `Usuario ${userId} debe existir en la base de prueba`);

  const session = SessionService.createSession({
    userId,
    scope: 'session',
    ttlSeconds: 3600
  });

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
      ...overrides,
      jti: session.jti
    },
    3600,
    'session'
  );
}

async function api(
  path: string,
  options: { method?: string; token?: string; body?: any } = {}
): Promise<{ status: number; body: any }> {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  });
  const body = await response.json().catch(() => ({}));
  return { status: response.status, body };
}

function capturePayload(marker: string) {
  return {
    semana: 51,
    ano: 2026,
    enteId: ENTE_A,
    payload: { marker, control: { enteAdscrito: ENTE_A } },
    indicadores: [
      { codigo: 'IEC', valor: 82.5, variables: { fuente: 'test' }, estatus: 'OPTIMO' }
    ]
  };
}

describe('Flujo RACI multi-usuario por ente y carga definitiva', () => {
  const operatorToken = () => tokenFor('USR-004');
  const coordinatorToken = () => tokenFor('USR-005');
  const authorityToken = () => tokenFor('USR-006');
  const outsiderOperatorToken = () => tokenFor('USR-008');
  const superAdminToken = () => tokenFor('USR-001');

  before(async () => {
    // La captura semanal solo está habilitada los viernes (hora de Venezuela).
    process.env.SGDO_TEST_NOW = '2026-12-18T15:00:00.000Z'; // Viernes 11:00 VET

    server = app.listen(0);
    await new Promise<void>(resolve => server.once('listening', () => resolve()));
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;

    // USR-004: operador en Alfa y Beta, además coordinador en Alfa (para probar
    // el bloqueo de autoaprobación). USR-005: coordinador independiente en Alfa.
    // USR-006: máxima autoridad del ente Alfa. USR-008: operador solo en Beta.
    EnteRoleService.assignRole({ userId: 'USR-004', enteId: ENTE_A, rolEnte: 'OPERADOR_ENTE', actorId: 'USR-001' });
    EnteRoleService.assignRole({ userId: 'USR-004', enteId: ENTE_A, rolEnte: 'COORDINADOR_INDICADORES_ENTE', actorId: 'USR-001' });
    EnteRoleService.assignRole({ userId: 'USR-005', enteId: ENTE_A, rolEnte: 'COORDINADOR_INDICADORES_ENTE', actorId: 'USR-001' });
    EnteRoleService.assignRole({ userId: 'USR-006', enteId: ENTE_A, rolEnte: 'AUTORIDAD_ENTE', actorId: 'USR-001' });
    EnteRoleService.assignRole({ userId: 'USR-008', enteId: ENTE_B, rolEnte: 'OPERADOR_ENTE', actorId: 'USR-001' });
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close(err => (err ? reject(err) : resolve()));
    });
  });

  test('Rechaza roles de ente inválidos y usuarios inexistentes', () => {
    const badRole = EnteRoleService.assignRole({
      userId: 'USR-004',
      enteId: ENTE_A,
      rolEnte: 'SUPER_ADMIN',
      actorId: 'USR-001'
    });
    assert.strictEqual(badRole.success, false);

    const noUser = EnteRoleService.assignRole({
      userId: 'USR-999',
      enteId: ENTE_A,
      rolEnte: 'OPERADOR_ENTE',
      actorId: 'USR-001'
    });
    assert.strictEqual(noUser.success, false);
  });

  test('Los endpoints administrativos de asignaciones exigen SUPER_ADMIN', async () => {
    const deniedGet = await api('/api/v1/admin/ente-assignments', { token: operatorToken() });
    assert.strictEqual(deniedGet.status, 403);

    const deniedPost = await api('/api/v1/admin/ente-assignments/assign', {
      method: 'POST',
      token: coordinatorToken(),
      body: { userId: 'USR-004', enteId: ENTE_A, rolEnte: 'AUTORIDAD_ENTE' }
    });
    assert.strictEqual(deniedPost.status, 403);

    const adminGet = await api('/api/v1/admin/ente-assignments', { token: superAdminToken() });
    assert.strictEqual(adminGet.status, 200);
    assert.ok(adminGet.body.assignments.some((a: any) => a.usuarioId === 'USR-004' && a.enteId === ENTE_A));
  });

  test('El operador guarda y actualiza borradores solo en su ente', async () => {
    const first = await api('/api/v1/captura/guardar', {
      method: 'POST',
      token: operatorToken(),
      body: capturePayload('v1')
    });
    assert.strictEqual(first.status, 200, JSON.stringify(first.body));
    assert.strictEqual(first.body.success, true);
    assert.strictEqual(first.body.estado, 'BORRADOR');
    assert.strictEqual(first.body.id, `CAP-2026-W51-${ENTE_A}`);

    const second = await api('/api/v1/captura/guardar', {
      method: 'POST',
      token: operatorToken(),
      body: capturePayload('v2')
    });
    assert.strictEqual(second.status, 200);
    assert.strictEqual(second.body.actualizado, true);
    assert.strictEqual(second.body.estado, 'BORRADOR');

    const duplicate = await api('/api/v1/captura/guardar', {
      method: 'POST',
      token: operatorToken(),
      body: capturePayload('v2')
    });
    assert.strictEqual(duplicate.status, 200);
    assert.strictEqual(duplicate.body.duplicado, true);

    // Operador de otro ente no puede capturar en Alfa.
    const crossEnte = await api('/api/v1/captura/guardar', {
      method: 'POST',
      token: outsiderOperatorToken(),
      body: capturePayload('cruzado')
    });
    assert.strictEqual(crossEnte.status, 403);

    // El coordinador no captura por diseño (separación de funciones).
    const coordinatorSave = await api('/api/v1/captura/guardar', {
      method: 'POST',
      token: coordinatorToken(),
      body: capturePayload('coordinador')
    });
    assert.strictEqual(coordinatorSave.status, 403);

    // La máxima autoridad del ente tampoco captura.
    const authoritySave = await api('/api/v1/captura/guardar', {
      method: 'POST',
      token: authorityToken(),
      body: capturePayload('autoridad')
    });
    assert.strictEqual(authoritySave.status, 403);
  });

  test('Enviar a revisión bloquea edición y exige ser OPERADOR_ENTE', async () => {
    const coordinatorSend = await api('/api/v1/captura/enviar', {
      method: 'POST',
      token: coordinatorToken(),
      body: { capturaId: `CAP-2026-W51-${ENTE_A}` }
    });
    assert.strictEqual(coordinatorSend.status, 403);

    const sent = await api('/api/v1/captura/enviar', {
      method: 'POST',
      token: operatorToken(),
      body: { capturaId: `CAP-2026-W51-${ENTE_A}` }
    });
    assert.strictEqual(sent.status, 200, JSON.stringify(sent.body));
    assert.strictEqual(sent.body.captura.estado, 'EN_REVISION');

    const editWhileReview = await api('/api/v1/captura/guardar', {
      method: 'POST',
      token: operatorToken(),
      body: capturePayload('v3-intento')
    });
    assert.strictEqual(editWhileReview.status, 409);
  });

  test('Un autor no puede aprobar su propia captura; el coordinador independiente sí', async () => {
    const selfApprove = await api('/api/v1/captura/revisar', {
      method: 'POST',
      token: operatorToken(), // también es coordinador en Alfa
      body: { capturaId: `CAP-2026-W51-${ENTE_A}`, decision: 'APROBAR' }
    });
    assert.strictEqual(selfApprove.status, 403);
    assert.match(selfApprove.body.message, /Separación de funciones/i);

    const authorityApprove = await api('/api/v1/captura/revisar', {
      method: 'POST',
      token: authorityToken(),
      body: { capturaId: `CAP-2026-W51-${ENTE_A}`, decision: 'APROBAR' }
    });
    assert.strictEqual(authorityApprove.status, 403);

    const observeWithoutReason = await api('/api/v1/captura/revisar', {
      method: 'POST',
      token: coordinatorToken(),
      body: { capturaId: `CAP-2026-W51-${ENTE_A}`, decision: 'OBSERVAR' }
    });
    assert.strictEqual(observeWithoutReason.status, 400);

    const observed = await api('/api/v1/captura/revisar', {
      method: 'POST',
      token: coordinatorToken(),
      body: {
        capturaId: `CAP-2026-W51-${ENTE_A}`,
        decision: 'OBSERVAR',
        comentario: 'Falta respaldo del indicador IEC.'
      }
    });
    assert.strictEqual(observed.status, 200, JSON.stringify(observed.body));
    assert.strictEqual(observed.body.captura.estado, 'OBSERVADO');
    assert.strictEqual(observed.body.captura.observaciones, 'Falta respaldo del indicador IEC.');

    const corrected = await api('/api/v1/captura/guardar', {
      method: 'POST',
      token: operatorToken(),
      body: capturePayload('v4-corregido')
    });
    assert.strictEqual(corrected.status, 200, JSON.stringify(corrected.body));
    assert.strictEqual(corrected.body.estado, 'CORREGIDO');

    const resent = await api('/api/v1/captura/enviar', {
      method: 'POST',
      token: operatorToken(),
      body: { capturaId: `CAP-2026-W51-${ENTE_A}` }
    });
    assert.strictEqual(resent.status, 200);
    assert.strictEqual(resent.body.captura.estado, 'EN_REVISION');

    const approved = await api('/api/v1/captura/revisar', {
      method: 'POST',
      token: coordinatorToken(),
      body: {
        capturaId: `CAP-2026-W51-${ENTE_A}`,
        decision: 'APROBAR',
        comentario: 'Revisado y conforme.'
      }
    });
    assert.strictEqual(approved.status, 200, JSON.stringify(approved.body));
    assert.strictEqual(approved.body.captura.estado, 'APROBADO');
    assert.strictEqual(approved.body.captura.aprobadoPor, 'USR-005');
    assert.ok(approved.body.captura.aprobadoAt);
  });

  test('La captura aprobada es inmutable a nivel de base de datos', async () => {
    const id = `CAP-2026-W51-${ENTE_A}`;
    const before = db.prepare('SELECT payload_json, estado FROM registros_captura WHERE id = ?').get(id) as any;
    assert.strictEqual(before.estado, 'APROBADO');

    const overwrite = await api('/api/v1/captura/guardar', {
      method: 'POST',
      token: operatorToken(),
      body: capturePayload('intento-post-aprobacion')
    });
    assert.strictEqual(overwrite.status, 409);

    assert.throws(() => {
      db.prepare(`UPDATE registros_captura SET payload_json = '{"hack":true}' WHERE id = ?`).run(id);
    }, /aprobada|cargada definitivamente/i);

    assert.throws(() => {
      db.prepare('DELETE FROM registros_captura WHERE id = ?').run(id);
    }, /aprobada|cargada definitivamente/i);

    assert.throws(() => {
      db.prepare('UPDATE valores_indicador SET valor_calculado = 99 WHERE captura_id = ?').run(id);
    }, /revisión o aprobada/i);
  });

  test('Consulta de estado e historial respeta roles por ente', async () => {
    const authority = await api(
      `/api/v1/captura/estado?enteId=${ENTE_A}&semana=51&ano=2026`,
      { token: authorityToken() }
    );
    assert.strictEqual(authority.status, 200, JSON.stringify(authority.body));
    assert.strictEqual(authority.body.captura.estado, 'APROBADO');
    assert.strictEqual(authority.body.permisos.puedeCapturar, false);
    assert.strictEqual(authority.body.permisos.puedeRevisar, false);
    assert.ok(authority.body.historial.length >= 5);
    const states = authority.body.historial.map((h: any) => h.estadoNuevo);
    assert.deepStrictEqual(
      states.filter((s: string) => ['EN_REVISION', 'OBSERVADO', 'APROBADO'].includes(s)).slice(-3),
      ['OBSERVADO', 'EN_REVISION', 'APROBADO']
    );

    const outsider = await api(
      `/api/v1/captura/estado?enteId=${ENTE_A}&semana=51&ano=2026`,
      { token: tokenFor('USR-010') }
    );
    assert.strictEqual(outsider.status, 403);

    const auditor = await api(
      `/api/v1/captura/estado?enteId=${ENTE_A}&semana=51&ano=2026`,
      { token: tokenFor('USR-007') }
    );
    assert.strictEqual(auditor.status, 200);
  });

  test('La bandeja de revisión solo muestra los entes coordinados o supervisados', async () => {
    // Nueva captura en Alfa pendiente de otra revisión no aplica; usamos Beta
    // pendiente para verificar filtrado por ente del coordinador.
    const betaSave = await api('/api/v1/captura/guardar', {
      method: 'POST',
      token: tokenFor('USR-008'),
      body: {
        ...capturePayload('beta'),
        semana: 52,
        enteId: ENTE_B
      }
    });
    assert.strictEqual(betaSave.status, 200, JSON.stringify(betaSave.body));

    const betaSend = await api('/api/v1/captura/enviar', {
      method: 'POST',
      token: tokenFor('USR-008'),
      body: { capturaId: `CAP-2026-W52-${ENTE_B}` }
    });
    assert.strictEqual(betaSend.status, 200, JSON.stringify(betaSend.body));

    const coordinatorBand = await api('/api/v1/captura/bandeja?estado=EN_REVISION', {
      token: coordinatorToken()
    });
    assert.strictEqual(coordinatorBand.status, 200);
    assert.ok(coordinatorBand.body.capturas.every((c: any) => c.enteId === ENTE_A));

    const adminBand = await api('/api/v1/captura/bandeja?estado=EN_REVISION', {
      token: superAdminToken()
    });
    assert.ok(adminBand.body.capturas.some((c: any) => c.enteId === ENTE_B));
  });

  test('El cierre de corte rechaza capturas aún no aprobadas por RACI', async () => {
    const close = await api('/api/v1/cortes/cerrar', {
      method: 'POST',
      token: superAdminToken(),
      body: { semana: 52, ano: 2026 }
    });
    assert.strictEqual(close.status, 409);
    assert.match(close.body.error, /aprobación RACI/i);
  });

  test('Los eventos de auditoría registran asignación y decisiones del flujo', () => {
    const events = db.prepare(`
      SELECT event_type FROM audit_events
      WHERE event_type IN ('ENTE_ROLE_ASSIGNED', 'CAPTURA_ENVIADA_REVISION', 'CAPTURA_OBSERVADA', 'CAPTURA_APROBADA')
    `).all() as Array<{ event_type: string }>;
    const types = new Set(events.map(e => e.event_type));
    assert.ok(types.has('ENTE_ROLE_ASSIGNED'));
    assert.ok(types.has('CAPTURA_ENVIADA_REVISION'));
    assert.ok(types.has('CAPTURA_OBSERVADA'));
    assert.ok(types.has('CAPTURA_APROBADA'));
  });
});
