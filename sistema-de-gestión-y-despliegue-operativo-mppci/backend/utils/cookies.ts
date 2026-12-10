import crypto from 'node:crypto';
import type { Response } from 'express';

export const SESSION_COOKIE = 'sgdo_session';
export const CSRF_COOKIE = 'sgdo_csrf';
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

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

  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: IS_PRODUCTION,
    sameSite: 'strict',
    path: '/',
    maxAge
  });

  res.cookie(CSRF_COOKIE, csrfToken, {
    httpOnly: false,
    secure: IS_PRODUCTION,
    sameSite: 'strict',
    path: '/',
    maxAge
  });
}

export function ensureCsrfCookie(res: Response, csrfToken?: string): string {
  const token = csrfToken || generateCsrfToken();
  res.cookie(CSRF_COOKIE, token, {
    httpOnly: false,
    secure: IS_PRODUCTION,
    sameSite: 'strict',
    path: '/',
    maxAge: 24 * 60 * 60 * 1000
  });
  return token;
}

export function clearSessionCookies(res: Response): void {
  res.clearCookie(SESSION_COOKIE, { path: '/' });
  res.clearCookie(CSRF_COOKIE, { path: '/' });
}
