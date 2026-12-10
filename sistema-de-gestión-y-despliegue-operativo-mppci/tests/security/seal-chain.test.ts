import { test, describe } from 'node:test';
import assert from 'node:assert';
import { db } from '../../backend/db/database';
import { SqliteStore } from '../../backend/db/sqliteStore';
import { SealService } from '../../backend/services/sealService';
import { AuditService } from '../../backend/services/auditService';

function createClosedCorte(semana: number, ano: number): number {
  const info = db.prepare(`
    INSERT INTO cortes_semanales (semana, ano, estado)
    VALUES (?, ?, 'ABIERTO')
  `).run(semana, ano);
  const corteId = Number(info.lastInsertRowid);
  const captureId = `CAP-${ano}-W${semana}-TEST`;

  db.prepare(`
    INSERT INTO registros_captura
      (id, corte_id, ente_id, usuario_id, idempotency_key, audit_hash, payload_json)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(captureId, corteId, 'TEST', 'USR-002', `IDEM-${semana}-${ano}`, 'hash-demo', '{}');

  const insertIndicator = db.prepare(`
    INSERT INTO valores_indicador
      (captura_id, codigo_indicador, valor_calculado, variables_json, estatus_evaluacion)
    VALUES (?, ?, ?, ?, 'OPTIMO')
  `);

  const kpis: Record<string, number> = {
    IEC: 84.2,
    IRT: 96.1,
    ICD: 72.8,
    EE: 8.7,
    IBS: 34.5,
    TRMD: 42,
    IAAE: 91,
    IVI: 0.18
  };
  for (const [code, value] of Object.entries(kpis)) {
    insertIndicator.run(captureId, code, value, '{}');
  }

  db.prepare(`
    UPDATE cortes_semanales SET estado = 'CERRADO', fecha_cierre = datetime('now') WHERE id = ?
  `).run(corteId);

  return corteId;
}

const signer = {
  id: 'USR-002',
  nombre: 'Ministro Demo',
  cedula: 'V-90000002',
  cargo: 'Ministro del Poder Popular para la Comunicación e Información'
};

describe('Suites de Seguridad: Sellos encadenados y Merkle RFC 6962', () => {
  test('El primer sello incluye 8 KPIs y parte de GENESIS', () => {
    const corteId = createClosedCorte(40, 2026);

    const seal = SealService.createSeal({
      corteId,
      signer,
      observations: 'Primer sello de prueba'
    });

    assert.strictEqual(seal.sequence, 1);
    assert.strictEqual(seal.previousSealHash, 'GENESIS');
    assert.strictEqual(seal.hashCompletoSha256.length, 64);
    assert.ok(seal.merkleRoot);

    const payload = seal.payload as any;
    assert.strictEqual(Object.keys(payload.kpis).length, 8);
    for (const code of ['IEC', 'IRT', 'ICD', 'EE', 'IBS', 'TRMD', 'IAAE', 'IVI']) {
      assert.ok(Object.prototype.hasOwnProperty.call(payload.kpis, code), `Debe incluir ${code}`);
    }
  });

  test('El segundo sello enlaza el hash del primero', () => {
    const first = db.prepare(`
      SELECT hashCompletoSha256 FROM sellos_criptograficos WHERE sequence = 1
    `).get() as { hashCompletoSha256: string };

    const corteId = createClosedCorte(41, 2026);
    const second = SealService.createSeal({
      corteId,
      signer,
      observations: 'Segundo sello de prueba'
    });

    assert.strictEqual(second.sequence, 2);
    assert.strictEqual(second.previousSealHash, first.hashCompletoSha256);
    assert.strictEqual(SealService.verifyChain().valid, true);
    assert.strictEqual(AuditService.verifyChain().valid, true);
  });

  test('No se permite sellar dos veces el mismo corte', () => {
    const row = db.prepare('SELECT corte_id FROM sellos_criptograficos WHERE sequence = 1')
      .get() as { corte_id: number };

    assert.throws(() => {
      SealService.createSeal({ corteId: row.corte_id, signer });
    });
  });

  test('Los sellos no se pueden actualizar ni eliminar', () => {
    const row = db.prepare('SELECT selloId FROM sellos_criptograficos LIMIT 1')
      .get() as { selloId: string };

    assert.throws(() => {
      db.prepare('UPDATE sellos_criptograficos SET estado = ? WHERE selloId = ?')
        .run('ADULTERADO', row.selloId);
    });

    assert.throws(() => {
      db.prepare('DELETE FROM sellos_criptograficos WHERE selloId = ?').run(row.selloId);
    });
  });
});
