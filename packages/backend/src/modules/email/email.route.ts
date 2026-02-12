import { Hono } from 'hono';
import type { AppContext } from '../../app.js';
import { verifyAdmin } from '../../middleware/auth.js';
import { rateLimitEmail } from '../../middleware/rate-limit.js';
import { successResponse } from '../../lib/response.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';
import { EmailService } from './email.service.js';

export const emailRoute = new Hono<AppContext>();
const emailService = EmailService.getInstance();

// POST /api/email/send — Send an email (admin, rate limited)
emailRoute.post('/send', verifyAdmin, rateLimitEmail, async (c) => {
  const body = await c.req.json();
  const { to, subject, html, text } = body;

  if (!to || !subject || !html) {
    throw new AppError('to, subject, and html are required', 400, ERROR_CODES.INVALID_INPUT);
  }

  const result = await emailService.sendEmail({ to, subject, html, text });
  return successResponse(c, result, 201);
});
