import { test, describe } from 'node:test';
import assert from 'node:assert';
import { INITIAL_USERS } from '../../src/data/usersData';
import {
  canAccessOperationalStage,
  canAccessSpecializedDashboards,
  getActiveOperationalStage,
  getDefaultModuleForUser,
  isMaximaAutoridad
} from '../../src/utils/operationalStages';

function userById(id: string) {
  const user = INITIAL_USERS.find(item => item.id === id);
  assert.ok(user, `Debe existir el usuario de prueba ${id}`);
  return user;
}

describe('Flujo operativo por etapas y acceso al tablero especializado', () => {
  test('Solo la Máxima Autoridad puede acceder al Tablero de control especializado', () => {
    assert.strictEqual(isMaximaAutoridad(userById('USR-002')), true);
    assert.strictEqual(canAccessSpecializedDashboards(userById('USR-002')), true);

    assert.strictEqual(canAccessSpecializedDashboards(userById('USR-001')), false);
    assert.strictEqual(canAccessSpecializedDashboards(userById('USR-003')), false);
    assert.strictEqual(canAccessSpecializedDashboards(userById('USR-004')), false);
  });

  test('El Super Administrador no hereda el tablero especializado sin simulación', () => {
    const superAdmin = userById('USR-001');
    assert.strictEqual(superAdmin.rolSistema, 'SUPER_ADMIN');
    assert.strictEqual(canAccessSpecializedDashboards(superAdmin), false);
  });

  test('Un operador de ente solo accede a la etapa de formularios oficiales', () => {
    const operador = userById('USR-004');
    assert.strictEqual(canAccessOperationalStage(operador, 1), true);
    assert.strictEqual(canAccessOperationalStage(operador, 2), false);
    assert.strictEqual(canAccessOperationalStage(operador, 3), false);
  });

  test('Un viceministro accede a las etapas operativas pero no al tablero especializado', () => {
    const viceministro = userById('USR-003');
    assert.strictEqual(canAccessOperationalStage(viceministro, 1), true);
    assert.strictEqual(canAccessOperationalStage(viceministro, 2), true);
    assert.strictEqual(canAccessOperationalStage(viceministro, 3), true);
    assert.strictEqual(canAccessSpecializedDashboards(viceministro), false);
  });

  test('El permiso explícito de cumplimiento habilita solo la etapa 3', () => {
    const soloCumplimiento = {
      ...userById('USR-004'),
      permisosModulos: ['CUMPLIMIENTO_SCIC' as const]
    };
    assert.strictEqual(canAccessOperationalStage(soloCumplimiento, 3), true);
    assert.strictEqual(canAccessOperationalStage(soloCumplimiento, 2), false);
  });

  test('La etapa activa se resuelve desde el módulo de navegación', () => {
    assert.strictEqual(getActiveOperationalStage('CAPTURA'), 1);
    assert.strictEqual(getActiveOperationalStage('CHECKLIST_ENTES'), 1);
    assert.strictEqual(getActiveOperationalStage('DASHBOARD'), 2);
    assert.strictEqual(getActiveOperationalStage('CUMPLIMIENTO_SCIC'), 3);
    assert.strictEqual(getActiveOperationalStage('EJE_1_MEDIOS'), null);
  });

  test('El módulo inicial prioriza el tablero operativo y nunca el especializado', () => {
    assert.strictEqual(getDefaultModuleForUser(userById('USR-001')), 'DASHBOARD');
    assert.strictEqual(getDefaultModuleForUser(userById('USR-002')), 'DASHBOARD');
    assert.strictEqual(getDefaultModuleForUser(userById('USR-003')), 'DASHBOARD');
    assert.strictEqual(getDefaultModuleForUser(userById('USR-004')), 'CAPTURA');
  });

  test('Sin usuario no se concede acceso a ninguna etapa', () => {
    assert.strictEqual(canAccessSpecializedDashboards(null), false);
    assert.strictEqual(canAccessOperationalStage(null, 1), false);
    assert.strictEqual(canAccessOperationalStage(null, 2), false);
    assert.strictEqual(canAccessOperationalStage(null, 3), false);
  });
});
