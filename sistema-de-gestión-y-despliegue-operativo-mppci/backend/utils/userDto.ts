import type { UserAccount } from '../../src/types';
import { EnteRoleService } from '../services/enteRoleService';

/**
 * Proyección pública de un usuario institucional.
 * Excluye deliberadamente hashes, sales, OTP y metadatos internos de recuperación.
 */
export type PublicUser = Omit<UserAccount, 'passwordHash' | 'passwordSalt'>;

export function toPublicUser(row: any): PublicUser {
  const permisos = Array.isArray(row.permisosModulos)
    ? row.permisosModulos
    : JSON.parse(row.permisos_modulos || '[]');

  return {
    id: row.id,
    nombre: row.nombre,
    apellido: row.apellido,
    cedula: row.cedula,
    email: row.email,
    telefono: row.telefono,
    telegram: row.telegram || undefined,
    enteAdscrito: row.ente_adscrito ?? row.enteAdscrito,
    cargo: row.cargo,
    dependencia: row.dependencia,
    rolSistema: (row.rol_sistema ?? row.rolSistema),
    raciRole: (row.raci_role ?? row.raciRole),
    estado: row.estado,
    nivelAcceso: (row.nivel_acceso ?? row.nivelAcceso),
    permisosModulos: permisos,
    dobleFactorAuth: false,
    ultimoAcceso: row.ultimo_acceso ?? row.ultimoAcceso ?? '',
    fechaCreacion: row.created_at ?? row.fechaCreacion ?? '',
    intentosFallidos: row.intentos_fallidos ?? row.intentosFallidos ?? 0,
    avatarBg: row.avatar_bg ?? row.avatarBg,
    estatusEnrolamiento: row.estatus_enrolamiento ?? row.estatusEnrolamiento,
    fotoPerfilUrl: row.foto_perfil_url ?? row.fotoPerfilUrl,
    boundDeviceId: row.bound_device_id ?? row.boundDeviceId,
    boundDeviceNombre: row.bound_device_nombre ?? row.boundDeviceNombre,
    fechaEnrolamiento: row.fecha_enrolamiento ?? row.fechaEnrolamiento,
    asignacionesEnte: EnteRoleService.getUserAssignments(row.id)
  };
}
