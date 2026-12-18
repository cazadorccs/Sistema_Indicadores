import { test, describe, before, after } from 'node:test';
import assert from 'node:assert';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { app } from '../../backend/app';
import { db } from '../../backend/db/database';
import { TokenService } from '../../backend/services/tokenService';
import { SessionService } from '../../backend/services/sessionService';
import { EnteRoleService } from '../../backend/services/enteRoleService';
import { getEpiWeekForIsoDate } from '../../backend/services/periodCalendarService';

let server: Server;
let baseUrl = '';

const ENTE_M = 'ENTE_PERIODICO_TEST';

function setNow(iso: string): void {
  process.env.SGDO_TEST_NOW = iso;
}

function tokenFor(userId: string, overrides: Record<string, any> = {}): string {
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

describe('Periodicidad diaria/semanal/mensual y consolidado mensual de solo lectura', () => {
  const operatorToken = () => tokenFor('USR-004');
  const coordinatorToken = () => tokenFor('USR-005');
  const outsiderToken = () => tokenFor('USR-010');

  before(async () => {
    server = app.listen(0);
    await new Promise<void>(resolve => server.once('listening', () => resolve()));
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;

    EnteRoleService.assignRole({ userId: 'USR-004', enteId: ENTE_M, rolEnte: 'OPERADOR_ENTE', actorId: 'USR-001' });
    EnteRoleService.assignRole({ userId: 'USR-005', enteId: ENTE_M, rolEnte: 'COORDINADOR_INDICADORES_ENTE', actorId: 'USR-001' });
  });

  after(async () => {
    delete process.env.SGDO_TEST_NOW;
    await new Promise<void>((resolve, reject) => {
      server.close(err => (err ? reject(err) : resolve()));
    });
  });

  test('Calendario y bloqueo semanal fuera del viernes', async () => {
    setNow('2026-12-17T15:00:00.000Z'); // Jueves 11:00 VET

    const calendar = await api('/api/v1/captura/calendario', { token: operatorToken() });
    assert.strictEqual(calendar.status, 200);
    assert.strictEqual(calendar.body.calendario.esViernes, false);
    assert.strictEqual(calendar.body.calendario.ventanas.SEMANAL.habilitada, false);
    assert.strictEqual(calendar.body.calendario.ventanas.DIARIA.habilitada, true);

    const rejected = await api('/api/v1/captura/guardar', {
      method: 'POST',
      token: operatorToken(),
      body: {
        tipoPeriodo: 'SEMANAL',
        semana: 51,
        ano: 2026,
        enteId: ENTE_M,
        payload: { intento: 'jueves' },
        indicadores: []
      }
    });
    assert.strictEqual(rejected.status, 403);
    assert.strictEqual(rejected.body.code, 'FUERA_DE_VENTANA');
  });

  test('Viernes 23:59 VET está abierto; sábado 00:00 VET está cerrado', async () => {
    setNow('2026-12-19T03:59:00.000Z'); // Viernes 23:59 VET
    const lateFriday = await api('/api/v1/captura/calendario', { token: operatorToken() });
    assert.strictEqual(lateFriday.body.calendario.esViernes, true);
    assert.strictEqual(lateFriday.body.calendario.fechaActual, '2026-12-18');

    setNow('2026-12-19T04:00:00.000Z'); // Sábado 00:00 VET
    const saturday = await api('/api/v1/captura/calendario', { token: operatorToken() });
    assert.strictEqual(saturday.body.calendario.esViernes, false);
    assert.strictEqual(saturday.body.calendario.fechaActual, '2026-12-19');

    const rejected = await api('/api/v1/captura/guardar', {
      method: 'POST',
      token: operatorToken(),
      body: {
        tipoPeriodo: 'SEMANAL',
        semana: 51,
        ano: 2026,
        enteId: ENTE_M,
        payload: { intento: 'sabado' },
        indicadores: []
      }
    });
    assert.strictEqual(rejected.status, 403);
  });

  test('Captura diaria: solo fecha actual, con flujo RACI y resumen semanal', async () => {
    setNow('2026-12-18T15:00:00.000Z');

    const future = await api('/api/v1/captura/guardar', {
      method: 'POST',
      token: operatorToken(),
      body: {
        tipoPeriodo: 'DIARIA',
        fechaReferencia: '2026-12-19',
        enteId: ENTE_M,
        payload: { fecha: 'futura' },
        indicadores: []
      }
    });
    assert.strictEqual(future.status, 403);
    assert.strictEqual(future.body.code, 'FECHA_FUTURA');

    const past = await api('/api/v1/captura/guardar', {
      method: 'POST',
      token: operatorToken(),
      body: {
        tipoPeriodo: 'DIARIA',
        fechaReferencia: '2026-12-17',
        enteId: ENTE_M,
        payload: { fecha: 'pasada' },
        indicadores: []
      }
    });
    assert.strictEqual(past.status, 403);

    const save = await api('/api/v1/captura/guardar', {
      method: 'POST',
      token: operatorToken(),
      body: {
        tipoPeriodo: 'DIARIA',
        fechaReferencia: '2026-12-18',
        enteId: ENTE_M,
        payload: { fecha: '2026-12-18' },
        indicadores: [
          { codigo: 'IAAE', valor: 80, variables: { NE: 8, NT: 10 }, estatus: 'OPTIMO' },
          { codigo: 'ODNP', valor: 2, variables: {}, estatus: 'OPTIMO' }
        ]
      }
    });
    assert.strictEqual(save.status, 200, JSON.stringify(save.body));
    assert.strictEqual(save.body.tipoPeriodo, 'DIARIA');
    assert.strictEqual(save.body.estado, 'BORRADOR');
    const capturaId = save.body.id;
    assert.strictEqual(capturaId, `CAP-DIARIA-2026-12-18-${ENTE_M}`);

    const send = await api('/api/v1/captura/enviar', {
      method: 'POST',
      token: operatorToken(),
      body: { capturaId }
    });
    assert.strictEqual(send.status, 200, JSON.stringify(send.body));
    assert.strictEqual(send.body.captura.estado, 'EN_REVISION');

    const selfReview = await api('/api/v1/captura/revisar', {
      method: 'POST',
      token: operatorToken(),
      body: { capturaId, decision: 'APROBAR' }
    });
    assert.strictEqual(selfReview.status, 403);

    const approve = await api('/api/v1/captura/revisar', {
      method: 'POST',
      token: coordinatorToken(),
      body: { capturaId, decision: 'APROBAR', comentario: 'Diaria conforme.' }
    });
    assert.strictEqual(approve.status, 200, JSON.stringify(approve.body));
    assert.strictEqual(approve.body.captura.estado, 'APROBADO');

    assert.throws(() => {
      db.prepare(`UPDATE registros_captura_periodica SET payload_json = '{"x":1}' WHERE id = ?`).run(capturaId);
    }, /aprobada|cargada definitivamente/i);

    const week = getEpiWeekForIsoDate('2026-12-18');
    const summary = await api(
      `/api/v1/captura/resumen-semanal?enteId=${ENTE_M}&semana=${week.semana}&ano=${week.ano}`,
      { token: coordinatorToken() }
    );
    assert.strictEqual(summary.status, 200, JSON.stringify(summary.body));
    assert.strictEqual(summary.body.resumen.diasConCapturaAprobada, 1);
    assert.ok(summary.body.resumen.advertencias.length >= 1);
    const iaae = summary.body.resumen.indicadores.find((i: any) => i.codigo === 'IAAE');
    assert.ok(iaae);
    assert.strictEqual(iaae.valorResumen, 80);
    assert.strictEqual(iaae.metodo, 'PROMEDIO');
  });

  test('Carga mensual directa solo el último viernes y consolidado mensual con advertencias', async () => {
    setNow('2026-12-18T15:00:00.000Z'); // viernes común, aún no es último viernes

    const earlyMonthly = await api('/api/v1/captura/guardar', {
      method: 'POST',
      token: operatorToken(),
      body: {
        tipoPeriodo: 'MENSUAL_DIRECTA',
        enteId: ENTE_M,
        payload: { intento: 'viernes comun' },
        indicadores: []
      }
    });
    assert.strictEqual(earlyMonthly.status, 403);

    setNow('2026-12-25T16:00:00.000Z'); // último viernes de diciembre 2026

    const calendar = await api('/api/v1/captura/calendario', { token: operatorToken() });
    assert.strictEqual(calendar.body.calendario.esUltimoViernesDelMes, true);
    assert.strictEqual(calendar.body.calendario.ventanas.MENSUAL_DIRECTA.habilitada, true);

    const save = await api('/api/v1/captura/guardar', {
      method: 'POST',
      token: operatorToken(),
      body: {
        tipoPeriodo: 'MENSUAL_DIRECTA',
        fechaReferencia: '2026-12',
        enteId: ENTE_M,
        payload: { mes: '2026-12' },
        indicadores: [{ codigo: 'RCVE', valor: 91.5, variables: { EE: 11, ES: 12 }, estatus: 'OPTIMO' }]
      }
    });
    assert.strictEqual(save.status, 200, JSON.stringify(save.body));
    assert.strictEqual(save.body.tipoPeriodo, 'MENSUAL_DIRECTA');
    assert.strictEqual(save.body.id, `CAP-MENSUAL-2026-12-${ENTE_M}`);

    const send = await api('/api/v1/captura/enviar', {
      method: 'POST',
      token: operatorToken(),
      body: { capturaId: save.body.id }
    });
    assert.strictEqual(send.status, 200);
    const approve = await api('/api/v1/captura/revisar', {
      method: 'POST',
      token: coordinatorToken(),
      body: { capturaId: save.body.id, decision: 'APROBAR', comentario: 'Mensual directa conforme.' }
    });
    assert.strictEqual(approve.status, 200, JSON.stringify(approve.body));

    // Vista previa de solo lectura con advertencias por semanas/diarias faltantes.
    const preview = await api(
      `/api/v1/consolidados/mensuales?enteId=${ENTE_M}&ano=2026&mes=12`,
      { token: coordinatorToken() }
    );
    assert.strictEqual(preview.status, 200, JSON.stringify(preview.body));
    assert.strictEqual(preview.body.soloLectura, true);
    assert.strictEqual(preview.body.consolidado.persistido, false);
    assert.ok(preview.body.consolidado.advertencias.some((w: any) => w.tipo === 'SEMANA_FALTANTE'));
    const rcve = preview.body.consolidado.items.find((i: any) => i.codigo === 'RCVE');
    assert.ok(rcve);
    assert.strictEqual(rcve.metodo, 'DIRECTO');
    assert.strictEqual(rcve.fuenteTipo, 'MENSUAL_DIRECTA');
    assert.strictEqual(rcve.valorConsolidado, 91.5);

    // Un usuario ajeno al ente no puede consultar ni generar.
    const deniedRead = await api(
      `/api/v1/consolidados/mensuales?enteId=${ENTE_M}&ano=2026&mes=12`,
      { token: outsiderToken() }
    );
    assert.strictEqual(deniedRead.status, 403);

    const deniedGenerate = await api('/api/v1/consolidados/mensuales/generar', {
      method: 'POST',
      token: outsiderToken(),
      body: { enteId: ENTE_M, ano: 2026, mes: 12 }
    });
    assert.strictEqual(deniedGenerate.status, 403);

    // Aprobar sin generar se rechaza.
    const approveEarly = await api('/api/v1/consolidados/mensuales/aprobar', {
      method: 'POST',
      token: coordinatorToken(),
      body: { enteId: ENTE_M, ano: 2026, mes: 12 }
    });
    assert.strictEqual(approveEarly.status, 409);

    // Generar consolidado persistido (con advertencias, sin bloqueo).
    const generate = await api('/api/v1/consolidados/mensuales/generar', {
      method: 'POST',
      token: coordinatorToken(),
      body: { enteId: ENTE_M, ano: 2026, mes: 12 }
    });
    assert.strictEqual(generate.status, 200, JSON.stringify(generate.body));
    assert.strictEqual(generate.body.consolidado.persistido, true);
    assert.strictEqual(generate.body.consolidado.consolidadoId, `CONS-2026-12-${ENTE_M}`);
    assert.strictEqual(generate.body.consolidado.estadoRegistro, 'GENERADO');
    assert.ok(generate.body.consolidado.advertencias.length > 0);
    assert.ok(
      generate.body.consolidado.fuentes.some(
        (f: any) => f.tipoFuente === 'MENSUAL_DIRECTA' && f.capturaId === save.body.id
      )
    );

    // Aprobar consolidado y verificar inmutabilidad.
    const approveCons = await api('/api/v1/consolidados/mensuales/aprobar', {
      method: 'POST',
      token: coordinatorToken(),
      body: { enteId: ENTE_M, ano: 2026, mes: 12 }
    });
    assert.strictEqual(approveCons.status, 200, JSON.stringify(approveCons.body));
    assert.strictEqual(approveCons.body.consolidado.estadoRegistro, 'APROBADO');
    assert.strictEqual(approveCons.body.consolidado.aprobadoPor, 'USR-005');

    const regenerate = await api('/api/v1/consolidados/mensuales/generar', {
      method: 'POST',
      token: coordinatorToken(),
      body: { enteId: ENTE_M, ano: 2026, mes: 12 }
    });
    assert.strictEqual(regenerate.status, 409);

    assert.throws(() => {
      db.prepare(`UPDATE consolidados_mensuales SET estado = 'GENERADO' WHERE ente_id = ?`).run(ENTE_M);
    }, /inmutable/i);
    assert.throws(() => {
      db.prepare(`DELETE FROM consolidados_mensuales WHERE ente_id = ?`).run(ENTE_M);
    }, /inmutable/i);
  });

  test('Auditoría registra generación y aprobación del consolidado mensual', () => {
    const rows = db.prepare(`
      SELECT event_type FROM audit_events
      WHERE event_type IN ('CONSOLIDADO_MENSUAL_GENERADO', 'CONSOLIDADO_MENSUAL_APROBADO')
    `).all() as Array<{ event_type: string }>;
    const types = new Set(rows.map(r => r.event_type));
    assert.ok(types.has('CONSOLIDADO_MENSUAL_GENERADO'));
    assert.ok(types.has('CONSOLIDADO_MENSUAL_APROBADO'));
  });
});
