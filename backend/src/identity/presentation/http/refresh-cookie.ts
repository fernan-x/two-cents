import { SESSION_IDLE_LIMIT_MS } from '@two-cents/shared/domain';
import type { CookieOptions, Request, Response } from 'express';

/**
 * The browser's refresh token (spec 007 R6): unreadable by page code, and sent to the session routes
 * only. Plain http in development cannot use `Secure`, nor the name prefix that requires it.
 */
export function refreshCookie(secure: boolean): {
  name: string;
  options: CookieOptions;
} {
  return {
    name: secure ? '__Secure-tc_refresh' : 'tc_refresh',
    options: {
      httpOnly: true,
      secure,
      sameSite: 'strict',
      path: '/v1/auth',
      maxAge: SESSION_IDLE_LIMIT_MS,
    },
  };
}

export function setRefreshCookie(
  res: Response,
  secure: boolean,
  token: string,
): void {
  const { name, options } = refreshCookie(secure);
  res.cookie(name, token, options);
}

export function clearRefreshCookie(res: Response, secure: boolean): void {
  const { name, options } = refreshCookie(secure);
  res.clearCookie(name, { ...options, maxAge: undefined });
}

export function readRefreshCookie(
  req: Request,
  secure: boolean,
): string | null {
  const { name } = refreshCookie(secure);
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const at = part.indexOf('=');
    if (at > 0 && part.slice(0, at).trim() === name) {
      try {
        return decodeURIComponent(part.slice(at + 1).trim()) || null;
      } catch {
        return null;
      }
    }
  }
  return null;
}
