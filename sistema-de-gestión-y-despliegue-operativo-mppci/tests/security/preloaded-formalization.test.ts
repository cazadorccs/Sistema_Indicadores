import { test, describe, beforeEach } from 'node:test';
import assert from 'node:assert';
import { db } from '../../backend/db/database';
import {
  SqliteStore,
  generateFormalizationInviteCode,
  hashFormalizationInvite,
  normalizeCedula
} from '../../backend/db/sqliteStore';

const TEST_PREFIX = 'USR-TEST-PRELOAD-';
const INVITE_CODE = 'K7M2P9QX4R';

function insertPreloaded(params: {
  id: string;
  cedula: string;
  email: string;
  ente?: string;
  inviteCode?: string;
  expiresAt?: number;
  usedAt?: string | null;
}): void {
  const code = params.inviteCode ?? INVITE_CODE;
  db.prepare(`
    INSERT INTO usuarios_institucionales (
      id, cedula, nombre, apellido, email, telefono, ente_adscrito,
      cargo, dependencia, rol_sistema, raci_role, estado, nivel_acceso,
      permisos_modulos, estatus_enrolamiento, formalization_invite_hash,
      formalization_invite_exp, formalization_invite_used_at
    ) VALUES (?, ?, 'Prueba', 'Precargado', ?, 'PENDIENTE', ?, 'Enlace', 'Ente de prueba',
      'SALA_OPERATIVA_ENTE', 'DIRECTOR_OPERACIONES', 'ACTIVO', 'CAPTURA_EDICION',
      '["CAPTURA"]', 'PRECARGADO', ?, ?, ?)
  `).run(
    params.id,
    params.cedula,
    params.email,
    params.ente || 'ENTE_TEST',
    hashFormalizationInvite(params.id, code),
    params.expiresAt ?? Date.now() + 60_000,
    params.usedAt ?? null
  );
}

beforeEach(() => {
  db.prepare(`DELETE FROM usuarios_institucionales WHERE id LIKE ?`).run(`${TEST_PREFIX}%`);
  // Garantiza que la semilla no intente recrear la tabla si está vacía.
  SqliteStore.seedUsuariosIfEmpty();
});

describe('Formalización de cuentas precargadas con invitación', () => {
  test('Normaliza cédulas venezolanas sin aceptar formatos inválidos', () => {
    assert.strictEqual(normalizeCedula('v-12345678'), 'V-12345678');
    assert.strictEqual(normalizeCedula('V 12345678'), 'V-12345678');
    assert.strictEqual(normalizeCedula('12345678'), 'V-12345678');
    assert.strictEqual(normalizeCedula('E-8765432'), 'E-8765432');
    assert.strictEqual(normalizeCedula(''), null);
    assert.strictEqual(normalizeCedula('abc'), null);
    assert.strictEqual(normalizeCedula('123'), null);
  });

  test('Acepta un código vigente y rechaza uno incorrecto', () => {
    const id = `${TEST_PREFIX}A`;
    insertPreloaded({ id, cedula: `PENDIENTE-${id}`, email: 'a@test.invalid' });

    const ok = SqliteStore.verifyFormalizationInvite(id, INVITE_CODE.toLowerCase());
    assert.strictEqual(ok.success, true);
    assert.strictEqual(ok.user.id, id);

    const bad = SqliteStore.verifyFormalizationInvite(id, 'CODIGO-MALO');
    assert.strictEqual(bad.success, false);
    assert.match(String(bad.error), /inválido/i);
  });

  test('Rechaza códigos vencidos o ya utilizados', () => {
    const expiredId = `${TEST_PREFIX}EXP`;
    insertPreloaded({
      id: expiredId,
      cedula: `PENDIENTE-${expiredId}`,
      email: 'exp@test.invalid',
      expiresAt: Date.now() - 1_000
    });
    const expired = SqliteStore.verifyFormalizationInvite(expiredId, INVITE_CODE);
    assert.strictEqual(expired.success, false);
    assert.match(String(expired.error), /vencido/i);

    const usedId = `${TEST_PREFIX}USED`;
    insertPreloaded({
      id: usedId,
      cedula: `PENDIENTE-${usedId}`,
      email: 'used@test.invalid',
      usedAt: new Date().toISOString()
    });
    const used = SqliteStore.verifyFormalizationInvite(usedId, INVITE_CODE);
    assert.strictEqual(used.success, false);
    assert.match(String(used.error), /utilizado/i);
  });

  test('Formaliza con cédula y teléfono, y consume la invitación', () => {
    const id = `${TEST_PREFIX}FORM`;
    insertPreloaded({ id, cedula: `PENDIENTE-${id}`, email: 'form@test.invalid' });

    const result = SqliteStore.formalizeUsuario({
      userId: id,
      password: 'ClaveSegura2026!',
      fotoPerfilUrl: 'data:image/png;base64,AAAA',
      boundDeviceId: 'DEV-TEST',
      boundDeviceNombre: 'Equipo de prueba',
      cedula: 'V-12345678',
      telefono: '+58 412 0000000',
      cargo: 'Enlace Operativo',
      dependencia: 'Ente de prueba'
    });

    assert.strictEqual(result.success, true, result.message);

    const row = db.prepare(`
      SELECT cedula, telefono, cargo, dependencia, estatus_enrolamiento,
             formalization_invite_used_at, password_hash
      FROM usuarios_institucionales WHERE id = ?
    `).get(id) as any;

    assert.strictEqual(row.cedula, 'V-12345678');
    assert.strictEqual(row.telefono, '+58 412 0000000');
    assert.strictEqual(row.cargo, 'Enlace Operativo');
    assert.strictEqual(row.dependencia, 'Ente de prueba');
    assert.strictEqual(row.estatus_enrolamiento, 'ENROLADO');
    assert.ok(row.formalization_invite_used_at);
    assert.ok(row.password_hash);

    const reused = SqliteStore.verifyFormalizationInvite(id, INVITE_CODE);
    assert.strictEqual(reused.success, false);
  });

  test('Rechaza una cédula duplicada o la ausencia de cédula provisional', () => {
    const first = `${TEST_PREFIX}DUP1`;
    insertPreloaded({ id: first, cedula: `PENDIENTE-${first}`, email: 'dup1@test.invalid' });
    const firstResult = SqliteStore.formalizeUsuario({
      userId: first,
      password: 'ClaveSegura2026!',
      fotoPerfilUrl: 'data:image/png;base64,AAAA',
      boundDeviceId: 'DEV-TEST-1',
      cedula: 'V-22222222',
      telefono: '+58 412 1111111'
    });
    assert.strictEqual(firstResult.success, true, firstResult.message);

    const second = `${TEST_PREFIX}DUP2`;
    insertPreloaded({ id: second, cedula: `PENDIENTE-${second}`, email: 'dup2@test.invalid' });

    const withoutCedula = SqliteStore.formalizeUsuario({
      userId: second,
      password: 'ClaveSegura2026!',
      fotoPerfilUrl: 'data:image/png;base64,AAAA',
      boundDeviceId: 'DEV-TEST-2',
      telefono: '+58 412 2222222'
    });
    assert.strictEqual(withoutCedula.success, false);
    assert.match(String(withoutCedula.message), /cédula/i);

    const duplicate = SqliteStore.formalizeUsuario({
      userId: second,
      password: 'ClaveSegura2026!',
      fotoPerfilUrl: 'data:image/png;base64,AAAA',
      boundDeviceId: 'DEV-TEST-2',
      cedula: 'V-22222222',
      telefono: '+58 412 2222222'
    });
    assert.strictEqual(duplicate.success, false);
    assert.match(String(duplicate.message), /ya está registrada/i);
  });

  test('El listado público agrupa por ente y no expone correo ni cédula', () => {
    const id = `${TEST_PREFIX}LIST`;
    insertPreloaded({ id, cedula: `PENDIENTE-${id}`, email: 'list@test.invalid', ente: 'ENTE_LISTA' });

    const groups = SqliteStore.getPreloadedFormalizationGroups();
    const group = groups.find(item => item.code === 'ENTE_LISTA');
    assert.ok(group, 'Debe existir el grupo del ente de prueba');
    const user = group!.usuarios.find(item => item.id === id);
    assert.ok(user, 'Debe aparecer el usuario precargado');
    assert.deepStrictEqual(Object.keys(user!).sort(), ['apellido', 'cargo', 'id', 'nombre']);
    assert.strictEqual((user as any).email, undefined);
    assert.strictEqual((user as any).cedula, undefined);
  });

  test('El código generado es legible y de la longitud esperada', () => {
    const code = generateFormalizationInviteCode();
    assert.strictEqual(code.length, 10);
    assert.match(code, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]+$/);
  });
});
