import crypto from 'node:crypto';
import { Request, Response, NextFunction } from 'express';
import { TokenService, UserSessionPayload } from '../services/tokenService';
import { SessionService, SessionRecord } from '../services/sessionService';
import { CSRF_COOKIE, SESSION_COOKIE, ensureCsrfCookie, parseCookies } from '../utils/cookies';

export interface AuthenticatedRequest extends Request {
  user?: UserSessionPayload;
  session?: SessionRecord;
  authSource?: 'bearer' | 'cookie';
}

function extractToken(req: Request): { token: string | null; source: 'bearer' | 'cookie' | null } {
  const authHeader = req.headers['authorization'];
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return { token: authHeader.substring(7), source: 'bearer' };
  }

  const cookieToken = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  if (cookieToken) {
    return { token: cookieToken, source: 'cookie' };
  }

  return { token: null, source: null };
}

/**
 * Middleware que verifica la validez del token de sesión Bearer
 */
export function authenticateToken(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const { token, source } = extractToken(req);

  if (!token) {
    return res.status(401).json({
      success: false,
      error: 'Acceso no autorizado: Token de sesión requerido.'
    });
  }

  const verification = TokenService.verifyToken(token);
  if (!verification.valid || !verification.payload) {
    return res.status(401).json({
      success: false,
      error: verification.error || 'Token de sesión inválido.'
    });
  }

  // Un token emitido para formalización no puede operar módulos ni administración.
  if (verification.payload.scope === 'formalization') {
    return res.status(401).json({
      success: false,
      error: 'El token de formalización no autoriza operaciones del sistema.'
    });
  }

  if (verification.payload.estado && verification.payload.estado !== 'ACTIVO') {
    return res.status(403).json({
      success: false,
      error: 'La cuenta no se encuentra activa.'
    });
  }

  if (!verification.payload.jti) {
    return res.status(401).json({
      success: false,
      error: 'Token sin identificador de sesión. Inicie sesión nuevamente.'
    });
  }

  const sessionCheck = SessionService.validateSession(verification.payload.jti);
  if (!sessionCheck.valid || !sessionCheck.session) {
    return res.status(401).json({
      success: false,
      error: sessionCheck.error || 'La sesión no es válida.'
    });
  }

  if (sessionCheck.session.user_id !== verification.payload.sub) {
    return res.status(401).json({
      success: false,
      error: 'La sesión no corresponde al usuario del token.'
    });
  }

  req.user = verification.payload;
  req.session = sessionCheck.session;
  req.authSource = source || undefined;

  if (source === 'cookie') {
    const cookies = parseCookies(req.headers.cookie);
    if (!cookies[CSRF_COOKIE]) {
      ensureCsrfCookie(res);
    }
  }

  next();
}

/**
 * Middleware exclusivo para completar la formalización inicial.
 * Solo acepta tokens con scope "formalization".
 */
export function authenticateFormalizationToken(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  const { token, source } = extractToken(req);

  if (!token) {
    return res.status(401).json({
      success: false,
      error: 'Se requiere el token temporal de formalización.'
    });
  }

  const verification = TokenService.verifyToken(token);
  if (!verification.valid || !verification.payload) {
    return res.status(401).json({
      success: false,
      error: verification.error || 'Token de formalización inválido.'
    });
  }

  if (verification.payload.scope !== 'formalization') {
    return res.status(403).json({
      success: false,
      error: 'El token no corresponde a un proceso de formalización.'
    });
  }

  if (!verification.payload.jti) {
    return res.status(401).json({
      success: false,
      error: 'Token de formalización sin sesión asociada.'
    });
  }

  const sessionCheck = SessionService.validateSession(verification.payload.jti);
  if (!sessionCheck.valid || !sessionCheck.session || sessionCheck.session.scope !== 'formalization') {
    return res.status(401).json({
      success: false,
      error: sessionCheck.error || 'La sesión de formalización no es válida.'
    });
  }

  if (sessionCheck.session.user_id !== verification.payload.sub) {
    return res.status(401).json({
      success: false,
      error: 'La sesión de formalización no corresponde al usuario del token.'
    });
  }

  req.user = verification.payload;
  req.session = sessionCheck.session;
  req.authSource = source || undefined;
  next();
}

/**
 * Middleware que exige uno o más roles de sistema o RACI autorizados
 */
export function requireRoles(...allowedRoles: string[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'Usuario no autenticado.' });
    }

    const { rolSistema, raciRole } = req.user;

    // Super Admin siempre tiene acceso
    if (rolSistema === 'SUPER_ADMIN') {
      return next();
    }

    const hasRole = allowedRoles.includes(rolSistema) || allowedRoles.includes(raciRole);
    if (!hasRole) {
      return res.status(403).json({
        success: false,
        error: `Acceso denegado: El rol '${rolSistema} / ${raciRole}' no posee los privilegios requeridos (${allowedRoles.join(', ')}).`
      });
    }

    next();
  };
}

/**
 * Middleware que exige permiso específico sobre un módulo del sistema
 */
export function requireModulePermission(moduleCode: string) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'Usuario no autenticado.' });
    }

    if (req.user.rolSistema === 'SUPER_ADMIN') {
      return next();
    }

    if (!req.user.permisosModulos || !req.user.permisosModulos.includes(moduleCode)) {
      return res.status(403).json({
        success: false,
        error: `Acceso denegado al módulo '${moduleCode}'.`
      });
    }

    next();
  };
}

/**
 * Exige un rol de sistema exacto, sin el bypass implícito de SUPER_ADMIN.
 * Se usa para la autoridad firmante del refrendo.
 */
export function requireExactRole(role: string) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'Usuario no autenticado.' });
    }

    if (req.user.rolSistema !== role) {
      return res.status(403).json({
        success: false,
        error: `La operación requiere el rol exacto '${role}'.`
      });
    }

    next();
  };
}

/**
 * Protección CSRF de doble envío para sesiones transportadas por cookie.
 * Los clientes Bearer no necesitan CSRF porque no dependen de cookies.
 */
export function csrfProtection(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return next();
  }

  if (req.authSource !== 'cookie') {
    return next();
  }

  const header = req.headers['x-csrf-token'];
  const cookie = parseCookies(req.headers.cookie)[CSRF_COOKIE];
  const headerValue = Array.isArray(header) ? header[0] : header;

  if (!headerValue || !cookie) {
    return res.status(403).json({
      success: false,
      error: 'Solicitud rechazada: falta el token CSRF.'
    });
  }

  const expected = Buffer.from(cookie);
  const actual = Buffer.from(String(headerValue));
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    return res.status(403).json({
      success: false,
      error: 'Solicitud rechazada: token CSRF inválido.'
    });
  }

  next();
}
