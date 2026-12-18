import { test, describe, before } from 'node:test';
import assert from 'node:assert';
import { INITIAL_USERS } from '../../src/data/usersData';
import {
  canUserCaptureForEnte,
  canUserReadEnteWorkflow,
  canUserReviewEnte,
  canUserWriteToModule,
  getUserEnteRoles
} from '../../src/utils/capturePermissions';
import { UserAccount } from '../../src/types';

function makeUser(overrides: Partial<UserAccount> = {}): UserAccount {
  const base = INITIAL_USERS.find(u => u.id === 'USR-004')!;
  return {
    ...base,
    enteAdscrito: 'VTV',
    rolSistema: 'SALA_OPERATIVA_ENTE',
    nivelAcceso: 'CAPTURA_EDICION',
    ...overrides
  };
}

describe('RACI por ente: roles múltiples y separación de funciones', () => {
  test('Un operador asignado captura y puede escribir en su ente', () => {
    const user = makeUser({
      asignacionesEnte: [{ enteId: 'VTV', rolEnte: 'OPERADOR_ENTE' }]
    });
    assert.deepStrictEqual(getUserEnteRoles(user, 'VTV'), ['OPERADOR_ENTE']);
    assert.strictEqual(canUserCaptureForEnte(user, 'VTV'), true);
    assert.strictEqual(canUserReviewEnte(user, 'VTV'), false);
    assert.strictEqual(canUserReadEnteWorkflow(user, 'VTV'), true);
    assert.strictEqual(canUserWriteToModule(user, 'EJE_1'), true);
  });

  test('La máxima autoridad del ente consulta pero no captura ni edita', () => {
    const user = makeUser({
      asignacionesEnte: [{ enteId: 'VTV', rolEnte: 'AUTORIDAD_ENTE' }]
    });
    assert.strictEqual(canUserCaptureForEnte(user, 'VTV'), false);
    assert.strictEqual(canUserReviewEnte(user, 'VTV'), false);
    assert.strictEqual(canUserReadEnteWorkflow(user, 'VTV'), true);
    assert.strictEqual(canUserWriteToModule(user, 'EJE_1'), false);
  });

  test('Un coordinador revisa y aprueba pero no captura por defecto', () => {
    const user = makeUser({
      asignacionesEnte: [{ enteId: 'VTV', rolEnte: 'COORDINADOR_INDICADORES_ENTE' }]
    });
    assert.strictEqual(canUserReviewEnte(user, 'VTV'), true);
    assert.strictEqual(canUserCaptureForEnte(user, 'VTV'), false);
    assert.strictEqual(canUserWriteToModule(user, 'EJE_1'), false);
  });

  test('Un usuario puede tener roles distintos en entes distintos', () => {
    const user = makeUser({
      asignacionesEnte: [
        { enteId: 'VTV', rolEnte: 'OPERADOR_ENTE' },
        { enteId: 'RNV', rolEnte: 'COORDINADOR_INDICADORES_ENTE' }
      ]
    });
    assert.strictEqual(canUserCaptureForEnte(user, 'VTV'), true);
    assert.strictEqual(canUserCaptureForEnte(user, 'RNV'), false);
    assert.strictEqual(canUserReviewEnte(user, 'RNV'), true);
    assert.strictEqual(canUserReviewEnte(user, 'VTV'), false);
  });

  test('Una revocación explícita (arreglo vacío) no se resucita por el rol histórico', () => {
    const user = makeUser({ asignacionesEnte: [] });
    assert.deepStrictEqual(getUserEnteRoles(user, 'VTV'), []);
    assert.strictEqual(canUserCaptureForEnte(user, 'VTV'), false);
    assert.strictEqual(canUserWriteToModule(user, 'EJE_1'), false);
  });

  test('Sin asignaciones del backend se conserva la compatibilidad histórica', () => {
    const legacy = makeUser();
    delete (legacy as any).asignacionesEnte;
    assert.deepStrictEqual(getUserEnteRoles(legacy, 'VTV'), ['OPERADOR_ENTE']);
    assert.strictEqual(canUserCaptureForEnte(legacy, 'VTV'), true);
  });

  test('Roles globales: auditor consulta cualquier ente, ministro no captura', () => {
    const auditor = makeUser({ rolSistema: 'AUDITOR_CONTRALOR', enteAdscrito: 'MPPCI_CENTRAL' });
    assert.strictEqual(canUserReadEnteWorkflow(auditor, 'VTV'), true);
    assert.strictEqual(canUserCaptureForEnte(auditor, 'VTV'), false);

    const ministro = makeUser({ rolSistema: 'MINISTRO', enteAdscrito: 'MPPCI_CENTRAL' });
    assert.strictEqual(canUserCaptureForEnte(ministro, 'VTV'), false);
    assert.strictEqual(canUserReadEnteWorkflow(ministro, 'VTV'), true);
  });
});
