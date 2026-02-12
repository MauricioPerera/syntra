import type { ErrorHandler } from 'hono';
import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';

export const errorHandler: ErrorHandler = (err, c) => {
  // AppError (expected application errors)
  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error({ err, path: c.req.path }, 'AppError');
    }
    return c.json(
      {
        error: err.code,
        message: err.message,
        statusCode: err.statusCode,
        ...(err.nextActions && { nextActions: err.nextActions }),
      },
      err.statusCode as any,
    );
  }

  // JSON parse errors
  if (err.name === 'SyntaxError' && err.message?.includes('JSON')) {
    return c.json(
      {
        error: 'INVALID_INPUT',
        message: 'Invalid JSON in request body',
        statusCode: 400,
      },
      400,
    );
  }

  // Zod validation errors
  if (err.name === 'ZodError') {
    return c.json(
      {
        error: 'INVALID_INPUT',
        message: 'Validation failed',
        statusCode: 400,
      },
      400,
    );
  }

  // PostgreSQL errors (from pg driver)
  const pgErr = err as any;
  if (pgErr.code && pgErr.severity) {
    const status = pgErr.code === '23505' ? 409 : pgErr.code === '23503' ? 400 : 500;
    const code = pgErr.code === '23505' ? 'ALREADY_EXISTS' : pgErr.code === '23503' ? 'DB_CONSTRAINT_VIOLATION' : 'DB_QUERY_ERROR';
    return c.json(
      {
        error: code,
        message: pgErr.detail || pgErr.message || 'Database error',
        statusCode: status,
      },
      status as any,
    );
  }

  // Unknown errors
  logger.error({ err, path: c.req.path, method: c.req.method }, 'Unhandled error');
  return c.json(
    {
      error: 'INTERNAL_ERROR',
      message: 'Internal server error',
      statusCode: 500,
    },
    500,
  );
};
