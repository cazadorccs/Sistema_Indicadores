import crypto from 'node:crypto';
import type { Response } from 'express';
import { env } from '../config/env';

export const SESSION_COOKIE = 'sgdo_session';
export const CSRF_COOKIE = 'sgdo_csrf';

/**
 * Determina si las cookies deben llevar el atributo Secure.
 * En un despliegue HTTP explícito (COOKIE_SECURE=false) no se marca Secure,
 * porque el navegador no enviaría la cookie sobre http:// y el login fallaría.
 */
export function shouldUseSecureCookies(res: Response): boolean {
  if (env.cookieSecure !== undefined) return env.cookieSecure;
  if (env.nodeEnv !== 'production') return false;
  return Boolean(res.req?.secure);
}

export function parseCookies(header?: string): Record<string, string> {
  if (!header) return {};

  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!name) continue;
    result[name] = decodeURIComponent(value);
  }
  return result;
}

export function generateCsrfToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function setSessionCookies(
  res: Response,
  token: string,
  ttlSeconds: number,
  csrfToken: string
): void {
  const maxAge = ttlSeconds * 1000;
  const secure = shouldUseSecureCookies(res);

  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure,
    sameSite: 'strict',
    path: '/',
    maxAge
  });

  res.cookie(CSRF_COOKIE, csrfToken, {
    httpOnly: false,
    secure,
    sameSite: 'strict',
    path: '/',
    maxAge
  });
}

export function ensureCsrfCookie(res: Response, csrfToken?: string): string {
  const token = csrfToken || generateCsrfToken();
  res.cookie(CSRF_COOKIE, token, {
    httpOnly: false,
    secure: shouldUseSecureCookies(res),
    sameSite: 'strict',
    path: '/',
    maxAge: 24 * 60 * 60 * 1000
  });
  return token;
}

export function clearSessionCookies(res: Response): void {
  const options = {
    path: '/',
    secure: shouldUseSecureCookies(res),
    sameSite: 'strict' as const
  };
  res.clearCookie(SESSION_COOKIE, options);
  res.clearCookie(CSRF_COOKIE, options);
}
