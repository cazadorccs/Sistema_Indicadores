import 'dotenv/config';
import { db } from '../backend/db/database';
import { SqliteStore } from '../backend/db/sqliteStore';
import { PasswordCryptoService } from '../backend/services/passwordService';
import { SessionService } from '../backend/services/sessionService';
import { AuditService } from '../backend/services/auditService';

/**
 * Restablece de forma controlada la contraseña del primer SUPER_ADMIN.
 *
 * Uso:
 *   BOOTSTRAP_ADMIN_PASSWORD="clave-de-al-menos-12-caracteres" npm run bootstrap:admin
 *
 * El funcionario deberá formalizar su cuenta y vincular el dispositivo en el
 * siguiente inicio de sesión. No se aceptan credenciales por defecto.
 */
const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;

if (!password || password.length < 12) {
  console.error(
    'Defina BOOTSTRAP_ADMIN_PASSWORD con al menos 12 caracteres antes de ejecutar este comando.'
  );
  process.exit(1);
}

SqliteStore.seedUsuariosIfEmpty();

const admin = db.prepare(`
  SELECT id, nombre, apellido
  FROM usuarios_institucionales
  WHERE rol_sistema = 'SUPER_ADMIN'
  ORDER BY id ASC
  LIMIT 1
`).get() as { id: string; nombre: string; apellido: string } | undefined;

if (!admin) {
  console.error('No se encontró un usuario SUPER_ADMIN en la base de datos.');
  process.exit(1);
}

const { hash, salt } = PasswordCryptoService.hashPassword(password);

db.prepare(`
  UPDATE usuarios_institucionales
  SET password_hash = ?,
      password_salt = ?,
      estatus_enrolamiento = 'PRECARGADO',
      bound_device_id = NULL,
      bound_device_nombre = NULL,
      estado = 'ACTIVO',
      intentos_fallidos = 0,
      updated_at = datetime('now')
  WHERE id = ?
`).run(hash, salt, admin.id);

const revoked = SessionService.revokeAllForUser(admin.id, 'bootstrap_admin_reset');
AuditService.logEvent({
  eventType: 'ADMIN_BOOTSTRAP_PASSWORD_RESET',
  actorId: 'SYSTEM',
  actorRole: 'SYSTEM',
  entityType: 'usuario',
  entityId: admin.id,
  result: 'SUCCESS',
  details: { revokedSessions: revoked }
});

console.log(
  `Contraseña de bootstrap asignada a ${admin.nombre} ${admin.apellido} (${admin.id}). ` +
  `Sesiones revocadas: ${revoked}. ` +
  'El siguiente inicio de sesión exigirá la formalización y vinculación del dispositivo.'
);
