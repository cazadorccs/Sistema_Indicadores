import { IndicatorModule, UserAccount } from '../types';
import { getAuthorizedCaptureModules } from './capturePermissions';

export type OperationalStageId = 1 | 2 | 3;

export interface OperationalStageDefinition {
  id: OperationalStageId;
  title: string;
  shortTitle: string;
  description: string;
  module: IndicatorModule;
}

export const SPECIALIZED_DASHBOARD_MODULES: IndicatorModule[] = [
  'DASHBOARD_CIBERDEFENSA',
  'DASHBOARD_NOC',
  'DASHBOARD_DIGITAL',
  'DASHBOARD_OPERATIVIDAD',
  'DASHBOARD_EXECUTIVE_CLEVEL'
];

export const OPERATIONAL_STAGE_DEFINITIONS: OperationalStageDefinition[] = [
  {
    id: 1,
    title: 'Formularios Oficiales para Recabar Información',
    shortTitle: 'Formularios Oficiales',
    description:
      'Captura de indicadores de gestión y despliegue operativo, conforme al checklist de indicadores por ente.',
    module: 'CAPTURA'
  },
  {
    id: 2,
    title: 'Tablero Principal',
    shortTitle: 'Tablero Principal',
    description:
      'Mapa con levantamiento y recolección de información operativa del corte vigente.',
    module: 'DASHBOARD'
  },
  {
    id: 3,
    title: 'Cumplimiento por Frecuencia SCIC',
    shortTitle: 'Cumplimiento SCIC',
    description:
      'Seguimiento de indicadores diarios, semanales, mensuales y estratégicos.',
    module: 'CUMPLIMIENTO_SCIC'
  }
];

const CAPTURE_STAGE_MODULES: IndicatorModule[] = [
  'CAPTURA',
  'CAPTURA_SCIC_ENTE',
  'CAPTURA_CONTROL',
  'CAPTURA_EJE_1',
  'CAPTURA_EJE_2',
  'CAPTURA_EJE_3',
  'CAPTURA_EJE_4',
  'CHECKLIST_ENTES'
];

/**
 * El tablero de control especializado es una vista reservada a la Máxima
 * Autoridad. El Super Administrador no hereda este acceso; puede revisarlo
 * únicamente mediante la simulación explícita de un usuario MINISTRO.
 */
export function isMaximaAutoridad(user: UserAccount | null | undefined): boolean {
  if (!user) return false;
  return user.raciRole === 'MAXIMA_AUTORIDAD' || user.rolSistema === 'MINISTRO';
}

export function canAccessSpecializedDashboards(
  user: UserAccount | null | undefined
): boolean {
  return isMaximaAutoridad(user);
}

export function canAccessOperationalStage(
  user: UserAccount | null | undefined,
  stage: OperationalStageId
): boolean {
  if (!user) return false;

  if (stage === 1) {
    return (
      user.permisosModulos.includes('CAPTURA') ||
      getAuthorizedCaptureModules(user).length > 0
    );
  }

  if (stage === 3) {
    return (
      user.permisosModulos.includes('CUMPLIMIENTO_SCIC') ||
      user.permisosModulos.includes('DASHBOARD') ||
      isMaximaAutoridad(user)
    );
  }

  // La etapa 2 comparte la autorización del tablero operativo.
  return user.permisosModulos.includes('DASHBOARD') || isMaximaAutoridad(user);
}

export function getActiveOperationalStage(
  module: IndicatorModule
): OperationalStageId | null {
  if (module === 'DASHBOARD') return 2;
  if (module === 'CUMPLIMIENTO_SCIC') return 3;
  if (CAPTURE_STAGE_MODULES.includes(module)) return 1;
  return null;
}

export function getDefaultModuleForUser(user: UserAccount): IndicatorModule {
  if (canAccessOperationalStage(user, 2)) return 'DASHBOARD';
  if (canAccessOperationalStage(user, 1)) return 'CAPTURA';

  const fallback = user.permisosModulos.find(
    module => !SPECIALIZED_DASHBOARD_MODULES.includes(module as IndicatorModule)
  );
  return (fallback as IndicatorModule | undefined) || 'CAPTURA';
}
