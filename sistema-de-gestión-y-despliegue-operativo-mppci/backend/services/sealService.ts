import crypto from 'node:crypto';
import { db, withTransaction } from '../db/database';
import { MerkleService } from './merkleService';
import { AuditService } from './auditService';
import { KpiService, REQUIRED_MACRO_KPIS } from './kpiService';
import { canonicalJson } from '../utils/canonicalJson';

const SEAL_FORMAT_VERSION = 'SEAL-V2';

export interface SealSigner {
  id: string;
  nombre: string;
  cedula: string;
  cargo: string;
}

export interface SealResult {
  selloId: string;
  hashCompletoSha256: string;
  merkleRoot: string;
  previousSealHash: string;
  sequence: number;
  payloadHash: string;
  payload: Record<string, unknown>;
}

function buildMerkleLeaves(payload: any): string[] {
  const kpiLeaves = REQUIRED_MACRO_KPIS.map(
    code => `kpi:${code}:${payload.kpis[code]}`
  );
  const captureLeaves = (payload.captures || []).map((capture: any) =>
    `captura:${capture.id}:${capture.enteId}:${capture.auditHash}`
  );
  return [...kpiLeaves, ...captureLeaves];
}

export class SealService {
  static createSeal(params: {
    corteId: number;
    signer: SealSigner;
    observations?: string;
  }): SealResult {
    const { corteId, signer, observations } = params;

    return withTransaction(() => {
      const corte = db.prepare('SELECT * FROM cortes_semanales WHERE id = ?')
        .get(corteId) as any;

      if (!corte) {
        throw new Error('El corte semanal indicado no existe.');
      }
      if (corte.estado !== 'CERRADO') {
        throw new Error('Solo se puede refrendar un corte en estado CERRADO.');
      }

      const existing = db.prepare('SELECT selloId FROM sellos_criptograficos WHERE corte_id = ?')
        .get(corteId);
      if (existing) {
        throw new Error('El corte ya tiene un sello de refrendo.');
      }

      const previous = db.prepare(`
        SELECT sequence, hashCompletoSha256
        FROM sellos_criptograficos
        WHERE sequence IS NOT NULL
        ORDER BY sequence DESC
        LIMIT 1
      `).get() as { sequence: number; hashCompletoSha256: string } | undefined;

      const previousSealHash = previous?.hashCompletoSha256 || 'GENESIS';
      const sequence = (previous?.sequence || 0) + 1;

      const captures = db.prepare(`
        SELECT id, ente_id, audit_hash
        FROM registros_captura
        WHERE corte_id = ?
        ORDER BY id ASC
      `).all(corteId) as Array<{ id: string; ente_id: string; audit_hash: string }>;

      const snapshot = KpiService.getSnapshot(corte);
      const timestamp = new Date().toISOString();

      const payload = {
        version: SEAL_FORMAT_VERSION,
        signatureMode: 'INTEGRITY_ONLY',
        corte: { id: corte.id, semana: corte.semana, ano: corte.ano },
        kpis: snapshot.values,
        kpiSources: snapshot.sources,
        formulaVersion: snapshot.formulaVersion,
        captureCount: snapshot.captureCount,
        captures: captures.map(capture => ({
          id: capture.id,
          enteId: capture.ente_id,
          auditHash: capture.audit_hash
        })),
        previousSealHash,
        signer,
        observations: observations || '',
        timestamp
      };

      const merkleRoot = MerkleService.buildTree(buildMerkleLeaves(payload)).root;
      const payloadWithMerkle = { ...payload, merkleRoot };
      const payloadJson = canonicalJson(payloadWithMerkle);
      const payloadHash = crypto
        .createHash('sha256')
        .update(payloadJson)
        .digest('hex')
        .toUpperCase();

      const sealHash = crypto
        .createHash('sha256')
        .update(`${previousSealHash}|${payloadHash}|${merkleRoot}`)
        .digest('hex')
        .toUpperCase();

      const selloId = `MPPCI-AUTH-${sealHash.substring(0, 8)}-${Date.now().toString(36).toUpperCase()}`;

      db.prepare(`
        INSERT INTO sellos_criptograficos (
          selloId, hashCompletoSha256, timestamp, semanaEpidemiologica,
          ministro, cedula, cargo, observaciones, estado, kpisSellados, merkleRoot,
          corte_id, sequence, previous_seal_hash, payload_hash, formato_version,
          firmante_id, kpis_json, payload_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        selloId,
        sealHash,
        timestamp,
        corte.semana,
        signer.nombre,
        signer.cedula,
        signer.cargo,
        observations || '',
        'APROBADO_Y_SELLADO',
        JSON.stringify(snapshot.values),
        merkleRoot,
        corteId,
        sequence,
        previousSealHash,
        payloadHash,
        SEAL_FORMAT_VERSION,
        signer.id,
        JSON.stringify(snapshot.values),
        payloadJson
      );

      db.prepare(`
        UPDATE cortes_semanales
        SET estado = 'REFRENDADO', fecha_cierre = ?
        WHERE id = ?
      `).run(timestamp, corteId);

      AuditService.logEvent({
        eventType: 'SEAL_CREATED',
        actorId: signer.id,
        actorRole: signer.cargo,
        entityType: 'corte',
        entityId: String(corteId),
        result: 'SUCCESS',
        details: {
          selloId,
          sequence,
          merkleRoot,
          previousSealHash,
          formulaVersion: snapshot.formulaVersion,
          kpiCount: REQUIRED_MACRO_KPIS.length,
          captureCount: captures.length
        }
      });

      return {
        selloId,
        hashCompletoSha256: sealHash,
        merkleRoot,
        previousSealHash,
        sequence,
        payloadHash,
        payload: payloadWithMerkle
      };
    });
  }

  static verifyChain(): { valid: boolean; checked: number; error?: string } {
    const rows = db.prepare(`
      SELECT selloId, sequence, previous_seal_hash, hashCompletoSha256,
             payload_hash, merkleRoot AS merkle_root, payload_json
      FROM sellos_criptograficos
      WHERE sequence IS NOT NULL
      ORDER BY sequence ASC
    `).all() as Array<{
      selloId: string;
      sequence: number;
      previous_seal_hash: string;
      hashCompletoSha256: string;
      payload_hash: string;
      merkle_root: string;
      payload_json: string;
    }>;

    let previousHash = 'GENESIS';
    for (const row of rows) {
      if (row.previous_seal_hash !== previousHash) {
        return {
          valid: false,
          checked: row.sequence,
          error: `Cadena de sellos rota en la secuencia ${row.sequence}.`
        };
      }

      if (!row.payload_json) {
        return {
          valid: false,
          checked: row.sequence,
          error: `El sello ${row.selloId} no tiene payload verificable.`
        };
      }

      const payload = JSON.parse(row.payload_json);
      const expectedMerkle = MerkleService.buildTree(buildMerkleLeaves(payload)).root;
      if (expectedMerkle !== row.merkle_root) {
        return {
          valid: false,
          checked: row.sequence,
          error: `Raíz Merkle inválida en la secuencia ${row.sequence}.`
        };
      }

      const expectedPayloadHash = crypto
        .createHash('sha256')
        .update(row.payload_json)
        .digest('hex')
        .toUpperCase();
      if (expectedPayloadHash !== row.payload_hash) {
        return {
          valid: false,
          checked: row.sequence,
          error: `Payload alterado en la secuencia ${row.sequence}.`
        };
      }

      const expectedSealHash = crypto
        .createHash('sha256')
        .update(`${row.previous_seal_hash}|${row.payload_hash}|${row.merkle_root}`)
        .digest('hex')
        .toUpperCase();
      if (expectedSealHash !== row.hashCompletoSha256) {
        return {
          valid: false,
          checked: row.sequence,
          error: `Hash de sello inválido en la secuencia ${row.sequence}.`
        };
      }

      previousHash = row.hashCompletoSha256;
    }

    return { valid: true, checked: rows.length };
  }
}
