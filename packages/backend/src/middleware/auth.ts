import type { MiddlewareHandler } from 'hono';
import { getCookie } from 'hono/cookie';
import { AppError } from '../lib/errors.js';
import { verifyAccessToken } from '../lib/token.js';
import { ERROR_CODES } from '@syntra/shared';

/**
 * Extract Bearer token from Authorization header.
 */
function extractBearer(header: string | undefined): string | null {
  if (!header?.startsWith('Bearer ')) return null;
  return header.slice(7);
}

/**
 * Extract API key from Bearer token (ik_ prefix) or X-API-Key header.
 */
function extractApiKey(c: any): string | null {
  const bearer = extractBearer(c.req.header('Authorization'));
  if (bearer?.startsWith('ik_')) return bearer;
  return c.req.header('X-API-Key') ?? null;
}

/**
 * Verify a user via JWT access token or API key.
 * Sets c.var.user or c.var.apiKey + c.var.authenticated.
 */
export const verifyUser: MiddlewareHandler = async (c, next) => {
  // Try API key first
  const apiKey = extractApiKey(c);
  if (apiKey) {
    // Lazy import to avoid circular deps
    const { SecretService } = await import('../modules/secrets/secret.service.js');
    const isValid = await SecretService.getInstance().verifyApiKey(apiKey);
    if (!isValid) {
      throw new AppError('Invalid API key', 401, ERROR_CODES.AUTH_INVALID_API_KEY);
    }
    c.set('authenticated', true);
    c.set('apiKey', apiKey);
    return next();
  }

  // Try JWT token
  const token = extractBearer(c.req.header('Authorization'));
  if (!token) {
    throw new AppError(
      'Authentication required',
      401,
      ERROR_CODES.AUTH_INVALID_CREDENTIALS,
      'Provide a Bearer token in the Authorization header',
    );
  }

  try {
    const payload = await verifyAccessToken(token);
    c.set('user', { id: payload.sub, email: payload.email, role: payload.role });
  } catch (err: any) {
    if (err?.code === 'ERR_JWT_EXPIRED') {
      throw new AppError('Token expired', 401, ERROR_CODES.AUTH_TOKEN_EXPIRED, 'Refresh your token via POST /api/auth/refresh');
    }
    throw new AppError('Invalid token', 401, ERROR_CODES.AUTH_INVALID_TOKEN);
  }

  return next();
};

/**
 * Verify an admin user (role === 'project_admin').
 */
export const verifyAdmin: MiddlewareHandler = async (c, next) => {
  // Try API key first
  const apiKey = extractApiKey(c);
  if (apiKey) {
    const { SecretService } = await import('../modules/secrets/secret.service.js');
    const isValid = await SecretService.getInstance().verifyApiKey(apiKey);
    if (!isValid) {
      throw new AppError('Invalid API key', 401, ERROR_CODES.AUTH_INVALID_API_KEY);
    }
    c.set('authenticated', true);
    c.set('apiKey', apiKey);
    return next();
  }

  // Try JWT token
  const token = extractBearer(c.req.header('Authorization'));
  if (!token) {
    throw new AppError('Admin authentication required', 401, ERROR_CODES.AUTH_INVALID_CREDENTIALS);
  }

  try {
    const payload = await verifyAccessToken(token);
    if (payload.role !== 'project_admin') {
      throw new AppError('Admin access required', 403, ERROR_CODES.AUTH_UNAUTHORIZED);
    }
    c.set('user', { id: payload.sub, email: payload.email, role: payload.role });
  } catch (err: any) {
    if (err instanceof AppError) throw err;
    if (err?.code === 'ERR_JWT_EXPIRED') {
      throw new AppError('Token expired', 401, ERROR_CODES.AUTH_TOKEN_EXPIRED);
    }
    throw new AppError('Invalid token', 401, ERROR_CODES.AUTH_INVALID_TOKEN);
  }

  return next();
};

/**
 * Verify only API key authentication.
 */
export const verifyApiKey: MiddlewareHandler = async (c, next) => {
  const apiKey = extractApiKey(c);
  if (!apiKey) {
    throw new AppError('API key required', 401, ERROR_CODES.AUTH_INVALID_API_KEY, 'Provide an API key via X-API-Key header');
  }

  const { SecretService } = await import('../modules/secrets/secret.service.js');
  const isValid = await SecretService.getInstance().verifyApiKey(apiKey);
  if (!isValid) {
    throw new AppError('Invalid API key', 401, ERROR_CODES.AUTH_INVALID_API_KEY);
  }

  c.set('authenticated', true);
  c.set('apiKey', apiKey);
  return next();
};

/**
 * Verify JWT token only (no API key fallback).
 */
export const verifyToken: MiddlewareHandler = async (c, next) => {
  const token = extractBearer(c.req.header('Authorization'));
  if (!token) {
    throw new AppError('Authentication required', 401, ERROR_CODES.AUTH_INVALID_CREDENTIALS);
  }

  try {
    const payload = await verifyAccessToken(token);
    c.set('user', { id: payload.sub, email: payload.email, role: payload.role });
  } catch (err: any) {
    if (err?.code === 'ERR_JWT_EXPIRED') {
      throw new AppError('Token expired', 401, ERROR_CODES.AUTH_TOKEN_EXPIRED);
    }
    throw new AppError('Invalid token', 401, ERROR_CODES.AUTH_INVALID_TOKEN);
  }

  return next();
};
