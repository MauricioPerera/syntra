import type { MiddlewareHandler } from 'hono';
import type { ZodSchema } from 'zod';
import { AppError } from '../lib/errors.js';

/**
 * Validate JSON request body against a Zod schema.
 * Parsed result is stored in c.set('validatedBody', result).
 */
export function zBody<T>(schema: ZodSchema<T>): MiddlewareHandler {
  return async (c, next) => {
    const body = await c.req.json().catch(() => null);
    if (body === null) {
      throw new AppError('Request body must be valid JSON', 400, 'INVALID_INPUT');
    }
    const result = schema.safeParse(body);
    if (!result.success) {
      const msg = result.error.issues
        .map((e) => `${e.path.join('.')}: ${e.message}`)
        .join('; ');
      throw new AppError(msg, 400, 'INVALID_INPUT');
    }
    c.set('validatedBody', result.data as any);
    await next();
  };
}

/**
 * Validate query parameters against a Zod schema.
 * Parsed result is stored in c.set('validatedQuery', result).
 */
export function zQuery<T>(schema: ZodSchema<T>): MiddlewareHandler {
  return async (c, next) => {
    const query = c.req.query();
    const result = schema.safeParse(query);
    if (!result.success) {
      const msg = result.error.issues
        .map((e) => `${e.path.join('.')}: ${e.message}`)
        .join('; ');
      throw new AppError(msg, 400, 'INVALID_INPUT');
    }
    c.set('validatedQuery', result.data as any);
    await next();
  };
}

/**
 * Validate URL parameters against a Zod schema.
 * Parsed result is stored in c.set('validatedParams', result).
 */
export function zParam<T>(schema: ZodSchema<T>): MiddlewareHandler {
  return async (c, next) => {
    const params = c.req.param() as Record<string, string>;
    const result = schema.safeParse(params);
    if (!result.success) {
      const msg = result.error.issues
        .map((e) => `${e.path.join('.')}: ${e.message}`)
        .join('; ');
      throw new AppError(msg, 400, 'INVALID_INPUT');
    }
    c.set('validatedParams', result.data as any);
    await next();
  };
}
