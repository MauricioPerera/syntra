import type { MiddlewareHandler } from 'hono';
import { RateLimiterMemory } from 'rate-limiter-flexible';
import { AppError } from '../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';

// Global rate limiter: 3000 requests per 15 minutes per IP
const globalLimiter = new RateLimiterMemory({
  points: 3000,
  duration: 900, // 15 minutes
});

// Strict limiters for sensitive endpoints
const authLimiter = new RateLimiterMemory({
  points: 20,
  duration: 900, // 20 attempts per 15 minutes
});

const emailLimiter = new RateLimiterMemory({
  points: 5,
  duration: 300, // 5 emails per 5 minutes
});

const passwordResetLimiter = new RateLimiterMemory({
  points: 3,
  duration: 900, // 3 attempts per 15 minutes
});

function getClientIp(c: any): string {
  return (
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ||
    c.req.header('x-real-ip') ||
    'unknown'
  );
}

/**
 * Global rate limiter middleware.
 */
export const rateLimitGlobal: MiddlewareHandler = async (c, next) => {
  const ip = getClientIp(c);
  try {
    const res = await globalLimiter.consume(ip);
    c.header('X-RateLimit-Remaining', String(res.remainingPoints));
    c.header('X-RateLimit-Reset', String(Math.ceil(res.msBeforeNext / 1000)));
  } catch {
    throw new AppError('Too many requests', 429, ERROR_CODES.RATE_LIMITED, 'Wait before retrying');
  }
  return next();
};

/**
 * Auth endpoint rate limiter (login, register).
 */
export const rateLimitAuth: MiddlewareHandler = async (c, next) => {
  const ip = getClientIp(c);
  try {
    await authLimiter.consume(ip);
  } catch {
    throw new AppError('Too many authentication attempts', 429, ERROR_CODES.RATE_LIMITED, 'Wait 15 minutes before retrying');
  }
  return next();
};

/**
 * Email sending rate limiter.
 */
export const rateLimitEmail: MiddlewareHandler = async (c, next) => {
  const ip = getClientIp(c);
  try {
    await emailLimiter.consume(ip);
  } catch {
    throw new AppError('Too many email requests', 429, ERROR_CODES.RATE_LIMITED, 'Wait 5 minutes before retrying');
  }
  return next();
};

/**
 * Password reset rate limiter.
 */
export const rateLimitPasswordReset: MiddlewareHandler = async (c, next) => {
  const ip = getClientIp(c);
  try {
    await passwordResetLimiter.consume(ip);
  } catch {
    throw new AppError('Too many password reset attempts', 429, ERROR_CODES.RATE_LIMITED, 'Wait 15 minutes before retrying');
  }
  return next();
};
