import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { TokenService } from '../services/tokenService';
import { MerkleService } from '../services/merkleService';
import { PasswordCryptoService } from '../services/passwordService';
import { SqliteStore } from '../db/sqliteStore';
import { REGISTRATION_ENTES } from '../config/entes';
import {
  authenticateToken,
  authenticateFormalizationToken,
  csrfProtection,
  requireRoles,
  AuthenticatedRequest
} from '../middleware/authMiddleware';
import { rateLimit } from '../middleware/rateLimit';
import { toPublicUser } from '../utils/userDto';
import { SessionService } from '../services/sessionService';
import { AuditService } from '../services/auditService';
import { EnteRoleService, ENTE_ROLES, ENTE_ROLE_CONFIG } from '../services/enteRoleService';
import { withTransaction } from '../db/database';
import {
  clearSessionCookies,
  generateCsrfToken,
  parseCookies,
  setSessionCookies,
  CSRF_COOKIE,
  SESSION_COOKIE
} from '../utils/cookies';

export const authRouter = Router();

const MIN_PASSWORD_LENGTH = 10;
const FORBIDDEN_LEGACY_PASSWORDS = new Set(['admin123', 'mppci2026', '123456']);

function csvEscape(value: string): string {
  return `"${String(value).replace(/"/g, '""')}"`;
}

/**
 * Anexa una invitación aprobada al archivo local de entrega segura.
 * Si el archivo no se puede escribir, la aprobación no se revierte: el código
 * sigue disponible en la respuesta para el administrador.
 */
function appendApprovedInvitation(row: {
  id: string;
  ente: string;
  nombre: string;
  apellido: string;
  email: string;
  code: string;
  expiresAt: string;
}): void {
  const csvPath = path.join(process.cwd(), 'backend', 'data', 'invitaciones_formalizacion.csv');
  let content = fs.existsSync(csvPath) ? fs.readFileSync(csvPath, 'utf8') : '';

  if (!content.trim()) {
    content = ['id', 'ente', 'nombre', 'apellido', 'email', 'codigo_invitacion', 'vence']
      .map(csvEscape)
      .join(',') + '\r\n';
  } else if (!content.endsWith('\n')) {
    content += '\r\n';
  }

  content += [
    row.id,
    row.ente,
    row.nombre,
    row.apellido,
    row.email,
    row.code,
    row.expiresAt
  ].map(csvEscape).join(',') + '\r\n';

  fs.mkdirSync(path.dirname(csvPath), { recursive: true });
  fs.writeFileSync(csvPath, content, 'utf8');
}

/**
 * Inicio de sesión seguro con verificación scrypt y token de sesión.
 * Los usuarios PRECARGADOS reciben únicamente un token temporal de formalización.
 */
authRouter.post(
  ['/auth/login', '/v1/auth/login'],
  rateLimit({ keyPrefix: 'login', windowMs: 60_000, max: 10 }),
  (req, res) => {
    const { identifier, password, boundDeviceId } = req.body;

    if (!identifier || !password) {
      return res.status(400).json({
        success: false,
        error: 'Debe ingresar su identificación institucional y contraseña.'
      });
    }

    // Bloqueo explícito de credenciales históricas incluso si persiste un hash antiguo.
    if (FORBIDDEN_LEGACY_PASSWORDS.has(String(password))) {
      return res.status(401).json({
        success: false,
        error: 'Credenciales inválidas o cuenta no habilitada.'
      });
    }

    const user = SqliteStore.getUsuarioByIdentifier(String(identifier));
    const genericError = 'Credenciales inválidas o cuenta no habilitada.';

    if (!user) {
      AuditService.logEvent({
        eventType: 'LOGIN_FAILED',
        result: 'FAILURE',
        details: { reason: 'unknown_identifier' }
      });
      return res.status(401).json({ success: false, error: genericError });
    }

    if (user.estado !== 'ACTIVO' || user.estatus_enrolamiento === 'BLOQUEADO') {
      AuditService.logEvent({
        eventType: 'LOGIN_DENIED',
        actorId: user.id,
        actorRole: user.rol_sistema,
        entityType: 'usuario',
        entityId: user.id,
        result: 'DENIED',
        details: { reason: 'account_not_active' }
      });
      return res.status(403).json({
        success: false,
        error: 'La cuenta se encuentra bloqueada o suspendida. Contacte al administrador institucional.'
      });
    }

    let passwordValid = false;

    if (user.password_hash && user.password_salt) {
      passwordValid = PasswordCryptoService.verifyPassword(
        password,
        user.password_hash,
        user.password_salt
      );
    } else if (user.estatus_enrolamiento === 'PRECARGADO') {
      // Primer acceso exclusivo del SUPER_ADMIN mediante contraseña de bootstrap
      // suministrada por el operador. No existen credenciales por defecto.
      const bootstrapPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD;
      passwordValid =
        user.rol_sistema === 'SUPER_ADMIN' &&
        !!bootstrapPassword &&
        bootstrapPassword.length >= 12 &&
        password === bootstrapPassword;
    }

    if (!passwordValid) {
      const { bloqueado } = SqliteStore.registerFailedLogin(user.id);
      AuditService.logEvent({
        eventType: bloqueado ? 'LOGIN_BLOCKED' : 'LOGIN_FAILED',
        actorId: user.id,
        actorRole: user.rol_sistema,
        entityType: 'usuario',
        entityId: user.id,
        result: 'FAILURE',
        details: { reason: 'invalid_password', blocked: bloqueado }
      });
      return res.status(401).json({
        success: false,
        error: bloqueado
          ? 'Cuenta bloqueada por múltiples intentos fallidos. Contacte al administrador institucional.'
          : genericError
      });
    }

    const requiresFormalization = user.estatus_enrolamiento === 'PRECARGADO';
    const scope = requiresFormalization ? 'formalization' : 'session';
    const ttlSeconds = requiresFormalization ? 15 * 60 : 24 * 60 * 60;

    const session = withTransaction(() => {
      SqliteStore.registerSuccessfulLogin(user.id);
      const created = SessionService.createSession({
        userId: user.id,
        scope,
        ttlSeconds,
        ip: req.ip,
        userAgent: req.headers['user-agent']
      });

      AuditService.logEvent({
        eventType: requiresFormalization ? 'LOGIN_FORMALIZATION_STARTED' : 'LOGIN_SUCCESS',
        actorId: user.id,
        actorRole: user.rol_sistema,
        sessionId: created.jti,
        entityType: 'usuario',
        entityId: user.id,
        result: 'SUCCESS',
        details: { scope, requiresFormalization }
      });

      return created;
    });

    const token = TokenService.generateToken(
      {
        sub: user.id,
        cedula: user.cedula,
        nombre: user.nombre,
        apellido: user.apellido,
        enteAdscrito: user.ente_adscrito,
        rolSistema: user.rol_sistema,
        raciRole: user.raci_role,
        nivelAcceso: user.nivel_acceso,
        permisosModulos: user.permisosModulos || [],
        estado: user.estado,
        jti: session.jti
      },
      ttlSeconds,
      scope
    );

    const csrfToken = generateCsrfToken();
    setSessionCookies(res, token, ttlSeconds, csrfToken);

    return res.json({
      success: true,
      message: requiresFormalization
        ? 'Autenticación temporal válida. Complete la formalización de su cuenta.'
        : `Autenticación exitosa. Sesión iniciada para ${user.nombre} ${user.apellido}.`,
      token,
      csrfToken,
      user: toPublicUser(user),
      requiresFormalization
    });
  }
);

/**
 * Formalización inicial multi-dispositivo.
 * Requiere el token temporal emitido por el login y que el usuario sea el mismo.
 */
authRouter.post(
  ['/auth/formalize', '/v1/auth/formalize'],
  authenticateFormalizationToken,
  csrfProtection,
  (req: AuthenticatedRequest, res) => {
    const {
      userId,
      password,
      fotoPerfilUrl,
      boundDeviceId,
      boundDeviceNombre,
      cedula,
      telefono,
      cargo,
      dependencia
    } = req.body;

    if (!userId || !password) {
      return res.status(400).json({
        success: false,
        error: 'Se requiere userId y contraseña para formalizar la cuenta.'
      });
    }

    if (req.user?.sub !== userId) {
      return res.status(403).json({
        success: false,
        error: 'El token de formalización no corresponde al funcionario indicado.'
      });
    }

    if (String(password).length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({
        success: false,
        error: `La contraseña institucional debe contener al menos ${MIN_PASSWORD_LENGTH} caracteres.`
      });
    }

    const result = SqliteStore.formalizeUsuario({
      userId,
      password,
      fotoPerfilUrl: fotoPerfilUrl || '',
      boundDeviceId: boundDeviceId ? String(boundDeviceId) : null,
      boundDeviceNombre: boundDeviceNombre ? String(boundDeviceNombre) : undefined,
      cedula,
      telefono,
      cargo,
      dependencia
    });

    if (!result.success || !result.user) {
      return res.status(400).json(result);
    }

    const user = result.user;

    if (req.session?.id) {
      SessionService.revokeSession(req.session.id, 'formalization_completed');
    }

    const session = SessionService.createSession({
      userId: user.id,
      scope: 'session',
      ttlSeconds: 24 * 60 * 60,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    const token = TokenService.generateToken(
      {
        sub: user.id,
        cedula: user.cedula,
        nombre: user.nombre,
        apellido: user.apellido,
        enteAdscrito: user.ente_adscrito,
        rolSistema: user.rol_sistema,
        raciRole: user.raci_role,
        nivelAcceso: user.nivel_acceso,
        permisosModulos: user.permisosModulos || [],
        estado: user.estado,
        jti: session.jti
      },
      24 * 60 * 60,
      'session'
    );

    AuditService.logEvent({
      eventType: 'USER_FORMALIZED',
      actorId: user.id,
      actorRole: user.rol_sistema,
      sessionId: session.jti,
      entityType: 'usuario',
      entityId: user.id,
      result: 'SUCCESS',
      details: { boundDeviceRegistered: true }
    });

    const csrfToken = generateCsrfToken();
    setSessionCookies(res, token, 24 * 60 * 60, csrfToken);

    return res.json({
      success: true,
      message: result.message,
      token,
      csrfToken,
      user: toPublicUser(user)
    });
  }
);

/**
 * Selector público de cuentas precargadas: ente → funcionario.
 * Solo expone nombres y cargos; nunca correo, cédula ni teléfono.
 */
authRouter.get(
  ['/auth/preload/entes', '/v1/auth/preload/entes'],
  rateLimit({ keyPrefix: 'preload-entes', windowMs: 60_000, max: 30 }),
  (_req, res) => {
    return res.json({
      success: true,
      entes: SqliteStore.getPreloadedFormalizationGroups()
    });
  }
);

/**
 * Verificación de la invitación de un solo uso para iniciar la formalización.
 * Emite únicamente una sesión temporal con scope "formalization".
 */
authRouter.post(
  ['/auth/preload/verify', '/v1/auth/preload/verify'],
  rateLimit({ keyPrefix: 'preload-verify', windowMs: 60_000, max: 10 }),
  (req, res) => {
    const { userId, inviteCode } = req.body || {};

    if (!userId || !inviteCode) {
      return res.status(400).json({
        success: false,
        error: 'Seleccione su nombre e ingrese el código de invitación.'
      });
    }

    const result = SqliteStore.verifyFormalizationInvite(String(userId), String(inviteCode));

    if (!result.success || !result.user) {
      AuditService.logEvent({
        eventType: 'FORMALIZATION_INVITE_REJECTED',
        actorId: String(userId),
        result: 'FAILURE',
        entityType: 'usuario',
        entityId: String(userId),
        details: { reason: result.error }
      });

      return res.status(401).json({
        success: false,
        error: result.error || 'Código de invitación inválido.'
      });
    }

    const user = result.user;
    const ttlSeconds = 15 * 60;

    const session = SessionService.createSession({
      userId: user.id,
      scope: 'formalization',
      ttlSeconds,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    });

    const token = TokenService.generateToken(
      {
        sub: user.id,
        cedula: user.cedula,
        nombre: user.nombre,
        apellido: user.apellido,
        enteAdscrito: user.ente_adscrito,
        rolSistema: user.rol_sistema,
        raciRole: user.raci_role,
        nivelAcceso: user.nivel_acceso,
        permisosModulos: user.permisosModulos || [],
        estado: user.estado,
        jti: session.jti
      },
      ttlSeconds,
      'formalization'
    );

    const csrfToken = generateCsrfToken();
    setSessionCookies(res, token, ttlSeconds, csrfToken);

    AuditService.logEvent({
      eventType: 'FORMALIZATION_INVITE_VERIFIED',
      actorId: user.id,
      actorRole: user.rol_sistema,
      sessionId: session.jti,
      entityType: 'usuario',
      entityId: user.id,
      result: 'SUCCESS'
    });

    return res.json({
      success: true,
      requiresFormalization: true,
      token,
      csrfToken,
      user: toPublicUser(user)
    });
  }
);

/**
 * Catálogo público de entes habilitados para solicitar registro.
 */
authRouter.get(
  ['/auth/register/entes', '/v1/auth/register/entes'],
  rateLimit({ keyPrefix: 'register-entes', windowMs: 60_000, max: 30 }),
  (_req, res) => {
    return res.json({
      success: true,
      entes: REGISTRATION_ENTES
    });
  }
);

/**
 * Registro público de una cuenta no precargada. No crea acceso: deja una
 * solicitud pendiente de revisión administrativa.
 */
authRouter.post(
  ['/auth/register-request', '/v1/auth/register-request'],
  rateLimit({ keyPrefix: 'register-request', windowMs: 60_000, max: 5 }),
  (req, res) => {
    const {
      enteAdscrito,
      nombre,
      apellido,
      cedula,
      email,
      telefono,
      cargo,
      dependencia,
      password
    } = req.body || {};

    if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({
        success: false,
        message: `La contraseña debe contener al menos ${MIN_PASSWORD_LENGTH} caracteres.`
      });
    }

    if (FORBIDDEN_LEGACY_PASSWORDS.has(password)) {
      return res.status(400).json({
        success: false,
        message: 'La contraseña no puede ser una credencial histórica por defecto.'
      });
    }

    const result = SqliteStore.createRegistrationRequest({
      enteAdscrito: String(enteAdscrito || ''),
      nombre: String(nombre || ''),
      apellido: String(apellido || ''),
      cedula: String(cedula || ''),
      email: String(email || ''),
      telefono: String(telefono || ''),
      cargo: String(cargo || ''),
      dependencia: dependencia ? String(dependencia) : undefined,
      password
    });

    AuditService.logEvent({
      eventType: result.success ? 'REGISTRATION_REQUEST_CREATED' : 'REGISTRATION_REQUEST_REJECTED',
      actorRole: 'PUBLIC',
      entityType: 'solicitud_registro',
      entityId: result.requestId,
      result: result.success ? 'SUCCESS' : 'FAILURE',
      details: result.success
        ? { ente: String(enteAdscrito || '') }
        : { reason: result.message }
    });

    return res.status(result.success ? 200 : 400).json(result);
  }
);

/**
 * Recuperación de contraseña: deshabilitada temporalmente.
 *
 * No existe un canal institucional verificado para entregar el OTP. Devolverlo
 * en la respuesta HTTP anularía el segundo factor y permitiría tomar cualquier
 * cuenta conociendo cédula y correo/teléfono.
 */
authRouter.post(
  ['/auth/recovery/request', '/v1/auth/recovery/request'],
  rateLimit({ keyPrefix: 'recovery', windowMs: 60_000, max: 5 }),
  (_req, res) => {
    return res.status(503).json({
      success: false,
      error: 'La recuperación automática está temporalmente deshabilitada. Contacte al administrador institucional para validar su identidad por un canal seguro.'
    });
  }
);

authRouter.post(
  ['/auth/recovery/reset', '/v1/auth/recovery/reset'],
  rateLimit({ keyPrefix: 'recovery-reset', windowMs: 60_000, max: 5 }),
  (_req, res) => {
    return res.status(503).json({
      success: false,
      error: 'La recuperación automática está temporalmente deshabilitada. Contacte al administrador institucional.'
    });
  }
);

/**
 * Gestión Administrativa: listado de usuarios con estado de enrolamiento.
 */
authRouter.get(
  ['/admin/users', '/v1/admin/users'],
  authenticateToken,
  requireRoles('SUPER_ADMIN'),
  (_req, res) => {
    const users = SqliteStore.getUsuarios().map(toPublicUser);
    res.json({
      success: true,
      count: users.length,
      users
    });
  }
);

/**
 * Gestión Administrativa: alta directa de un funcionario.
 * Crea la cuenta en estado PRECARGADO y devuelve una invitación de un solo uso.
 * Opcionalmente acepta una contraseña provisional (mínimo 10 caracteres) que el
 * funcionario deberá reemplazar al completar su formalización.
 */
authRouter.post(
  ['/admin/users', '/v1/admin/users'],
  authenticateToken,
  csrfProtection,
  requireRoles('SUPER_ADMIN'),
  (req: AuthenticatedRequest, res) => {
    const {
      enteAdscrito,
      nombre,
      apellido,
      cedula,
      email,
      telefono,
      telegram,
      cargo,
      dependencia,
      rolSistema,
      raciRole,
      estado,
      nivelAcceso,
      permisosModulos,
      initialPassword
    } = req.body || {};

    const passwordProvided =
      initialPassword !== undefined && initialPassword !== null && String(initialPassword) !== '';
    if (passwordProvided) {
      const password = String(initialPassword);
      if (password.length < MIN_PASSWORD_LENGTH) {
        return res.status(400).json({
          success: false,
          error: `La contraseña provisional debe contener al menos ${MIN_PASSWORD_LENGTH} caracteres.`
        });
      }
      if (FORBIDDEN_LEGACY_PASSWORDS.has(password)) {
        return res.status(400).json({
          success: false,
          error: 'La contraseña provisional no puede ser una credencial histórica por defecto.'
        });
      }
    }

    const result = SqliteStore.adminCreatePreloadedUser({
      enteAdscrito,
      nombre,
      apellido,
      cedula,
      email,
      telefono,
      telegram,
      cargo,
      dependencia,
      rolSistema,
      raciRole,
      estado,
      nivelAcceso,
      permisosModulos,
      initialPassword: passwordProvided ? String(initialPassword) : null
    });

    if (!result.success || !result.user) {
      AuditService.logEvent({
        eventType: 'USER_CREATE_BY_ADMIN_REJECTED',
        actorId: req.user?.sub,
        actorRole: req.user?.rolSistema,
        sessionId: req.session?.id,
        entityType: 'usuario',
        result: 'FAILURE',
        details: { reason: result.message }
      });
      return res.status(400).json(result);
    }

    if (result.inviteCode) {
      try {
        appendApprovedInvitation({
          id: result.user.id,
          ente: result.user.ente_adscrito,
          nombre: result.user.nombre,
          apellido: result.user.apellido,
          email: result.user.email,
          code: result.inviteCode,
          expiresAt: String(result.inviteExpiresAt || '')
        });
      } catch (error) {
        console.warn('[Registro] No se pudo anexar la invitación al archivo local:', error);
      }
    }

    AuditService.logEvent({
      eventType: 'USER_CREATED_BY_ADMIN',
      actorId: req.user?.sub,
      actorRole: req.user?.rolSistema,
      sessionId: req.session?.id,
      entityType: 'usuario',
      entityId: result.user.id,
      result: 'SUCCESS',
      details: {
        ente: result.user.ente_adscrito,
        rolSistema: result.user.rol_sistema,
        initialPasswordSet: passwordProvided,
        inviteGenerated: Boolean(result.inviteCode)
      }
    });

    return res.status(201).json({
      success: true,
      message: passwordProvided
        ? `Funcionario ${result.user.nombre} ${result.user.apellido} registrado (${result.user.id}) con contraseña provisional. Deberá formalizar y cambiarla en su primer ingreso.`
        : result.message,
      user: toPublicUser(result.user),
      inviteCode: result.inviteCode,
      inviteExpiresAt: result.inviteExpiresAt,
      initialPasswordSet: passwordProvided
    });
  }
);

/**
 * Gestión Administrativa: edición persistente de un funcionario existente.
 * No cambia contraseña ni enrolamiento; si cambian atributos de seguridad
 * revoca las sesiones activas del usuario editado.
 */
authRouter.put(
  ['/admin/users/:userId', '/v1/admin/users/:userId'],
  authenticateToken,
  csrfProtection,
  requireRoles('SUPER_ADMIN'),
  (req: AuthenticatedRequest, res) => {
    const userId = String(req.params.userId || '').trim();
    if (!userId) {
      return res.status(400).json({ success: false, message: 'Se requiere userId.' });
    }

    const {
      enteAdscrito,
      nombre,
      apellido,
      cedula,
      email,
      telefono,
      telegram,
      cargo,
      dependencia,
      rolSistema,
      raciRole,
      estado,
      nivelAcceso,
      permisosModulos
    } = req.body || {};

    const result = withTransaction(() => {
      const updated = SqliteStore.adminUpdateUser(
        userId,
        {
          enteAdscrito,
          nombre,
          apellido,
          cedula,
          email,
          telefono,
          telegram,
          cargo,
          dependencia,
          rolSistema,
          raciRole,
          estado,
          nivelAcceso,
          permisosModulos
        },
        req.user?.sub
      );

      if (!updated.success || !updated.user) {
        AuditService.logEvent({
          eventType: 'USER_UPDATE_BY_ADMIN_REJECTED',
          actorId: req.user?.sub,
          actorRole: req.user?.rolSistema,
          sessionId: req.session?.id,
          entityType: 'usuario',
          entityId: userId,
          result: 'FAILURE',
          details: { reason: updated.message }
        });
        return { ...updated, revokedSessions: 0 };
      }

      const revoked = updated.securityChanged
        ? SessionService.revokeAllForUser(userId, 'profile_changed_by_admin')
        : 0;

      AuditService.logEvent({
        eventType: 'USER_UPDATED_BY_ADMIN',
        actorId: req.user?.sub,
        actorRole: req.user?.rolSistema,
        sessionId: req.session?.id,
        entityType: 'usuario',
        entityId: userId,
        result: 'SUCCESS',
        details: {
          changedFields: updated.changedFields || [],
          securityChanged: Boolean(updated.securityChanged),
          revokedSessions: revoked
        }
      });

      return { ...updated, revokedSessions: revoked };
    });

    if (!result.success || !result.user) {
      const status = /no encontrado/i.test(result.message) ? 404 : 400;
      return res.status(status).json(result);
    }

    return res.json({
      success: true,
      message: result.securityChanged
        ? `${result.message} Se revocaron ${result.revokedSessions} sesión(es) para aplicar los cambios.`
        : result.message,
      user: toPublicUser(result.user),
      changedFields: result.changedFields || [],
      securityChanged: Boolean(result.securityChanged),
      revokedSessions: result.revokedSessions || 0
    });
  }
);

/**
 * Gestión Administrativa: asignaciones RACI por ente (varias personas y roles
 * coexistentes en un mismo ente adscrito).
 */
authRouter.get(
  ['/admin/ente-assignments', '/v1/admin/ente-assignments'],
  authenticateToken,
  requireRoles('SUPER_ADMIN'),
  (req, res) => {
    const enteId = typeof req.query.enteId === 'string' && req.query.enteId
      ? req.query.enteId
      : undefined;
    const assignments = EnteRoleService.listAssignments(enteId);
    res.json({
      success: true,
      count: assignments.length,
      assignments,
      roles: ENTE_ROLES.map(role => ({ id: role, ...ENTE_ROLE_CONFIG[role] }))
    });
  }
);

authRouter.post(
  ['/admin/ente-assignments/assign', '/v1/admin/ente-assignments/assign'],
  authenticateToken,
  csrfProtection,
  requireRoles('SUPER_ADMIN'),
  (req: AuthenticatedRequest, res) => {
    const { userId, enteId, rolEnte } = req.body || {};
    const result = EnteRoleService.assignRole({
      userId,
      enteId,
      rolEnte,
      actorId: req.user?.sub,
      actorRole: req.user?.rolSistema,
      sessionId: req.session?.id
    });

    return res.status(result.success ? 200 : 400).json(result);
  }
);

authRouter.post(
  ['/admin/ente-assignments/revoke', '/v1/admin/ente-assignments/revoke'],
  authenticateToken,
  csrfProtection,
  requireRoles('SUPER_ADMIN'),
  (req: AuthenticatedRequest, res) => {
    const { userId, enteId, rolEnte } = req.body || {};
    const result = EnteRoleService.revokeRole({
      userId,
      enteId,
      rolEnte,
      actorId: req.user?.sub,
      actorRole: req.user?.rolSistema,
      sessionId: req.session?.id
    });

    return res.status(result.success ? 200 : 400).json(result);
  }
);

/**
 * Gestión Administrativa: solicitudes públicas de registro.
 */
authRouter.get(
  ['/admin/registration-requests', '/v1/admin/registration-requests'],
  authenticateToken,
  requireRoles('SUPER_ADMIN'),
  (req, res) => {
    const estado = typeof req.query.estado === 'string' && req.query.estado
      ? req.query.estado
      : undefined;
    const requests = SqliteStore.getRegistrationRequests(estado);
    res.json({
      success: true,
      count: requests.length,
      requests
    });
  }
);

authRouter.post(
  ['/admin/registration-requests/approve', '/v1/admin/registration-requests/approve'],
  authenticateToken,
  csrfProtection,
  requireRoles('SUPER_ADMIN'),
  (req: AuthenticatedRequest, res) => {
    const { requestId } = req.body || {};

    if (!requestId) {
      return res.status(400).json({ success: false, message: 'Se requiere requestId.' });
    }

    const result = SqliteStore.approveRegistrationRequest(
      String(requestId),
      req.user?.sub || 'SYSTEM'
    );

    if (!result.success || !result.user) {
      AuditService.logEvent({
        eventType: 'REGISTRATION_REQUEST_APPROVAL_FAILED',
        actorId: req.user?.sub,
        actorRole: req.user?.rolSistema,
        sessionId: req.session?.id,
        entityType: 'solicitud_registro',
        entityId: String(requestId),
        result: 'FAILURE',
        details: { reason: result.message }
      });

      return res.status(400).json(result);
    }

    AuditService.logEvent({
      eventType: 'REGISTRATION_REQUEST_APPROVED',
      actorId: req.user?.sub,
      actorRole: req.user?.rolSistema,
      sessionId: req.session?.id,
      entityType: 'solicitud_registro',
      entityId: String(requestId),
      result: 'SUCCESS',
      details: { createdUserId: result.user.id }
    });

    return res.json({
      success: true,
      message: result.message,
      user: toPublicUser(result.user)
    });
  }
);

authRouter.post(
  ['/admin/registration-requests/reject', '/v1/admin/registration-requests/reject'],
  authenticateToken,
  csrfProtection,
  requireRoles('SUPER_ADMIN'),
  (req: AuthenticatedRequest, res) => {
    const { requestId, motivo } = req.body || {};

    if (!requestId) {
      return res.status(400).json({ success: false, message: 'Se requiere requestId.' });
    }

    const result = SqliteStore.rejectRegistrationRequest(
      String(requestId),
      req.user?.sub || 'SYSTEM',
      String(motivo || 'Sin motivo indicado')
    );

    AuditService.logEvent({
      eventType: result.success ? 'REGISTRATION_REQUEST_REJECTED' : 'REGISTRATION_REQUEST_REJECTION_FAILED',
      actorId: req.user?.sub,
      actorRole: req.user?.rolSistema,
      sessionId: req.session?.id,
      entityType: 'solicitud_registro',
      entityId: String(requestId),
      result: result.success ? 'SUCCESS' : 'FAILURE',
      details: result.success ? undefined : { reason: result.message }
    });

    return res.status(result.success ? 200 : 400).json(result);
  }
);

/**
 * Gestión Administrativa: sesiones activas.
 */
authRouter.get(
  ['/admin/sessions', '/v1/admin/sessions'],
  authenticateToken,
  requireRoles('SUPER_ADMIN'),
  (req, res) => {
    const { userId } = req.query as Record<string, string>;
    const sessions = SessionService.listActiveSessions(userId);
    res.json({ success: true, count: sessions.length, sessions });
  }
);

authRouter.post(
  ['/admin/sessions/revoke', '/v1/admin/sessions/revoke'],
  authenticateToken,
  csrfProtection,
  requireRoles('SUPER_ADMIN'),
  (req: AuthenticatedRequest, res) => {
    const { sessionId, userId, all } = req.body;

    if (!sessionId && !(userId && all)) {
      return res.status(400).json({
        success: false,
        error: 'Indique sessionId o userId con all=true.'
      });
    }

    const revoked = sessionId
      ? (SessionService.revokeSession(sessionId, 'revoked_by_admin') ? 1 : 0)
      : SessionService.revokeAllForUser(userId, 'revoked_by_admin');

    AuditService.logEvent({
      eventType: 'SESSION_REVOKED',
      actorId: req.user?.sub,
      actorRole: req.user?.rolSistema,
      sessionId: req.session?.id,
      entityType: 'sesion',
      entityId: sessionId || userId,
      result: 'SUCCESS',
      details: { revoked, all: Boolean(all) }
    });

    res.json({ success: true, revoked });
  }
);

authRouter.post(
  ['/admin/sessions/cleanup', '/v1/admin/sessions/cleanup'],
  authenticateToken,
  csrfProtection,
  requireRoles('SUPER_ADMIN'),
  (req: AuthenticatedRequest, res) => {
    const retentionDays = Number(req.body?.retentionDays) || 30;
    const removed = SessionService.cleanupExpired(retentionDays);

    AuditService.logEvent({
      eventType: 'SESSIONS_CLEANED',
      actorId: req.user?.sub,
      actorRole: req.user?.rolSistema,
      sessionId: req.session?.id,
      entityType: 'sesion',
      result: 'SUCCESS',
      details: { retentionDays, removed }
    });

    res.json({ success: true, removed, retentionDays });
  }
);

/**
 * Gestión Administrativa: cambio manual de contraseña.
 */
authRouter.post(
  ['/admin/users/set-password', '/v1/admin/users/set-password'],
  authenticateToken,
  csrfProtection,
  requireRoles('SUPER_ADMIN'),
  (req: AuthenticatedRequest, res) => {
    const { userId, newPassword } = req.body;

    if (!userId || !newPassword) {
      return res.status(400).json({
        success: false,
        error: 'Se requiere userId y newPassword.'
      });
    }

    if (String(newPassword).length < MIN_PASSWORD_LENGTH) {
      return res.status(400).json({
        success: false,
        error: `La contraseña debe contener al menos ${MIN_PASSWORD_LENGTH} caracteres.`
      });
    }

    const result = withTransaction(() => {
      const changed = SqliteStore.adminSetPassword(userId, newPassword);
      if (!changed.success) return changed;

      const revoked = SessionService.revokeAllForUser(userId, 'password_changed_by_admin');
      AuditService.logEvent({
        eventType: 'USER_PASSWORD_CHANGED',
        actorId: req.user?.sub,
        actorRole: req.user?.rolSistema,
        sessionId: req.session?.id,
        entityType: 'usuario',
        entityId: userId,
        result: 'SUCCESS',
        details: { revokedSessions: revoked }
      });

      return changed;
    });

    if (!result.success) {
      return res.status(404).json(result);
    }

    return res.json(result);
  }
);

/**
 * Gestión Administrativa: restablecer funcionario a PRECARGADO.
 */
authRouter.post(
  ['/admin/users/reset-status', '/v1/admin/users/reset-status'],
  authenticateToken,
  csrfProtection,
  requireRoles('SUPER_ADMIN'),
  (req: AuthenticatedRequest, res) => {
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'Se requiere userId.'
      });
    }

    const result = withTransaction(() => {
      const reset = SqliteStore.adminResetToPrecargado(userId);
      if (!reset.success) return reset;

      const revoked = SessionService.revokeAllForUser(userId, 'enrollment_reset_by_admin');
      AuditService.logEvent({
        eventType: 'USER_ENROLLMENT_RESET',
        actorId: req.user?.sub,
        actorRole: req.user?.rolSistema,
        sessionId: req.session?.id,
        entityType: 'usuario',
        entityId: userId,
        result: 'SUCCESS',
        details: { revokedSessions: revoked }
      });

      return reset;
    });

    if (!result.success) {
      return res.status(404).json(result);
    }

    return res.json(result);
  }
);

/**
 * Consulta de sesión activa validando token Bearer.
 */
authRouter.get(
  ['/auth/session', '/v1/auth/session'],
  authenticateToken,
  (req: AuthenticatedRequest, res) => {
    const user = SqliteStore.getUsuarioByIdentifier(req.user?.sub || '');
    if (!user || user.estado !== 'ACTIVO') {
      return res.status(404).json({ success: false, error: 'Usuario no encontrado o inactivo.' });
    }

    return res.json({
      success: true,
      user: toPublicUser(user),
      sessionClaims: req.user
    });
  }
);

/**
 * Cierre de sesión formal.
 * La revocación server-side se incorporará con el almacén de sesiones (Fase 1).
 */
authRouter.post(['/auth/logout', '/v1/auth/logout'], (req, res) => {
  const cookies = parseCookies(req.headers.cookie);
  const sessionCookie = cookies[SESSION_COOKIE];
  const csrfCookie = cookies[CSRF_COOKIE];

  if (sessionCookie) {
    const csrfHeader = req.headers['x-csrf-token'];
    const csrfValue = Array.isArray(csrfHeader) ? csrfHeader[0] : csrfHeader;
    if (!csrfCookie || !csrfValue || csrfCookie !== String(csrfValue)) {
      return res.status(403).json({
        success: false,
        error: 'Solicitud rechazada: token CSRF inválido.'
      });
    }
  }

  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ')
    ? authHeader.substring(7)
    : sessionCookie || null;

  if (token) {
    const verification = TokenService.verifyToken(token);
    if (verification.valid && verification.payload?.jti) {
      SessionService.revokeSession(verification.payload.jti, 'logout');
      AuditService.logEvent({
        eventType: 'LOGOUT',
        actorId: verification.payload.sub,
        actorRole: verification.payload.rolSistema,
        sessionId: verification.payload.jti,
        entityType: 'sesion',
        entityId: verification.payload.jti,
        result: 'SUCCESS'
      });
    }
  }

  clearSessionCookies(res);
  res.json({
    success: true,
    message: 'Sesión finalizada formalmente.'
  });
});

/**
 * Verificador Forense de Inclusión en Árbol de Merkle.
 */
authRouter.post(
  ['/audit/merkle-verify', '/v1/audit/merkle-verify'],
  (req, res) => {
    const { leafData, proof, root } = req.body;

    if (!leafData || !proof || !root) {
      return res.status(400).json({
        success: false,
        error: 'Se requieren leafData, proof y root para verificar la inclusión Merkle.'
      });
    }

    const isValid = MerkleService.verifyProof(leafData, proof, root);

    return res.json({
      success: true,
      isValid,
      root,
      mensaje: isValid
        ? 'La prueba criptográfica de inclusión es válida y verificable.'
        : 'La prueba criptográfica falló: la hoja no pertenece a la raíz Merkle provista o fue adulterada.'
    });
  }
);
