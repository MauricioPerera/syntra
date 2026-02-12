import type { MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import { verifyCsrfToken } from '../lib/token.js';
import { AppError } from '../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';

/**
 * CSRF verification middleware for web clients.
 * Verifies the X-CSRF-Token header matches the HMAC of the refresh token cookie.
 * Only applies when a refresh token cookie is present (web clients).
 */
export const verifyCsrf: MiddlewareHandler = async (c, next) => {
  const refreshToken = getCookie(c, 'syntra_refresh_token');

  // Skip CSRF check for non-web clients (no cookie = API/mobile client)
  if (!refreshToken) {
    return next();
  }

  const csrfToken = c.req.header('X-CSRF-Token');
  if (!csrfToken) {
    throw new AppError(
      'CSRF token required for web clients',
      403,
      ERROR_CODES.AUTH_INVALID_CSRF_TOKEN,
      'Include X-CSRF-Token header from login/refresh response',
    );
  }

  if (!verifyCsrfToken(csrfToken, refreshToken)) {
    throw new AppError('Invalid CSRF token', 403, ERROR_CODES.AUTH_INVALID_CSRF_TOKEN);
  }

  return next();
};
