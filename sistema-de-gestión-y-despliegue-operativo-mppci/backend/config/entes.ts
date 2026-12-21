export type EnteEje = 'EJE_1' | 'EJE_2' | 'EJE_3' | 'EJE_4';

export interface RegistrationEnte {
  id: string;
  nombre: string;
  ejePrincipal: EnteEje;
}

/**
 * Entes adscritos habilitados para solicitud pública de registro.
 * Se excluyen los despachos centrales y viceministerios, que deben ser
 * precargados directamente por el administrador.
 */
export const REGISTRATION_ENTES: RegistrationEnte[] = [
  { id: 'TVES', nombre: 'Fundación Televisora Venezolana Social (TVES)', ejePrincipal: 'EJE_1' },
  { id: 'AVILA_TV', nombre: 'Fundación Ávila TV', ejePrincipal: 'EJE_1' },
  { id: 'VTV', nombre: 'C.A. Venezolana de Televisión', ejePrincipal: 'EJE_1' },
  { id: 'TELESUR', nombre: 'La Nueva Televisión del Sur (TELESUR)', ejePrincipal: 'EJE_1' },
  { id: 'TELESUR_VEN', nombre: 'La Nueva Televisión del Sur Venezuela, C.A.', ejePrincipal: 'EJE_1' },
  { id: 'YVKE', nombre: 'Radio Mundial, C.A. (YVKE)', ejePrincipal: 'EJE_1' },
  { id: 'YVKE_ZULIA', nombre: 'Radio Zulia, C.A.', ejePrincipal: 'EJE_1' },
  { id: 'YVKE_MARGARITA', nombre: 'Radio Margarita, C.A.', ejePrincipal: 'EJE_1' },
  { id: 'YVKE_ANDES', nombre: 'Radio Los Andes, C.A.', ejePrincipal: 'EJE_1' },
  { id: 'RNV', nombre: 'Radio Nacional de Venezuela, C.A.', ejePrincipal: 'EJE_1' },
  { id: 'AVN', nombre: 'Agencia Venezolana de Noticias, C.A.', ejePrincipal: 'EJE_1' },
  { id: 'LRDS', nombre: 'La Radio del Sur, C.A.', ejePrincipal: 'EJE_1' },
  { id: 'FRM', nombre: 'Fundación Radio Miraflores', ejePrincipal: 'EJE_1' },
  { id: 'CONATEL', nombre: 'Comisión Nacional de Telecomunicaciones', ejePrincipal: 'EJE_2' },
  { id: 'COVETEL', nombre: 'Corporación Venezolana de Telecomunicaciones S.A.', ejePrincipal: 'EJE_2' },
  { id: 'REDTV', nombre: 'Red de Transmisiones de Venezuela, C.A.', ejePrincipal: 'EJE_2' },
  { id: 'SAINGO', nombre: 'Servicio Autónomo Imprenta Nacional y Gaceta Oficial', ejePrincipal: 'EJE_3' },
  { id: 'CORREO_ORINOCO', nombre: 'Fundación Correo del Orinoco', ejePrincipal: 'EJE_3' },
  { id: 'CEAM', nombre: 'Complejo Editorial Alfredo Maneiro', ejePrincipal: 'EJE_3' },
  { id: 'CEBAC', nombre: 'Complejo Editorial Batalla de Carabobo S.A.', ejePrincipal: 'EJE_3' },
  { id: 'AVP', nombre: 'Agencia Venezolana de Publicidad, S.A.', ejePrincipal: 'EJE_3' },
  { id: 'VILLA_CINE', nombre: 'Fundación La Villa del Cine', ejePrincipal: 'EJE_3' },
  { id: 'AMAZONIA_FILMS', nombre: 'Fundación Amazonia Films', ejePrincipal: 'EJE_3' },
  { id: 'FPNP', nombre: 'Fundación Premio Nacional de Periodismo', ejePrincipal: 'EJE_3' },
  { id: 'POLIEDRO_CARACAS', nombre: 'Fundación Poliedro de Caracas', ejePrincipal: 'EJE_3' }
];

export function getRegistrationEnte(id: string): RegistrationEnte | undefined {
  return REGISTRATION_ENTES.find(ente => ente.id === id);
}

/**
 * Entes centrales y viceministerios que no usan registro público, pero sí
 * pueden ser provisionados directamente por un SUPER_ADMIN.
 */
const CENTRAL_PROVISIONING_ENTES: RegistrationEnte[] = [
  { id: 'VSCC', nombre: 'Vicepresidencia Sectorial de Comunicación y Cultura', ejePrincipal: 'EJE_4' },
  { id: 'MPPCI_CENTRAL', nombre: 'MPPCI Central - Sede Principal', ejePrincipal: 'EJE_4' },
  { id: 'MIPCCI_CENTRAL', nombre: 'Sede Central - Despacho del Ministro MPPCI', ejePrincipal: 'EJE_4' },
  { id: 'VM_COM_INFO', nombre: 'Viceministerio de Comunicación e Información', ejePrincipal: 'EJE_4' },
  { id: 'VM_GESTION_COM', nombre: 'Viceministerio de Gestión Comunicacional', ejePrincipal: 'EJE_4' },
  { id: 'VM_PLANIF_ESTRAT', nombre: 'Viceministerio de Planificación Estratégica', ejePrincipal: 'EJE_4' },
  { id: 'VM_SOPORTE_PLATAFORMA', nombre: 'Viceministerio de Soporte de Plataforma Comunicacional', ejePrincipal: 'EJE_4' }
];

export function getProvisioningEnte(id: string): RegistrationEnte | undefined {
  return getRegistrationEnte(id) || CENTRAL_PROVISIONING_ENTES.find(ente => ente.id === id);
}

/**
 * Permisos iniciales de captura según el eje principal del ente.
 */
export function defaultPermissionsForEnte(ente: RegistrationEnte): string[] {
  const permissions = ['CAPTURA', 'AUDITORIA_RACI'];

  switch (ente.ejePrincipal) {
    case 'EJE_1':
      permissions.push('EJE_1_MEDIOS');
      break;
    case 'EJE_2':
      permissions.push('EJE_2_PLATAFORMAS');
      break;
    case 'EJE_3':
      permissions.push('EJE_3_GESTION');
      break;
    case 'EJE_4':
      permissions.push('EJE_4_MIPCCI');
      break;
  }

  return permissions;
}
