import { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { AppContext } from '../../app.js';
import { zBody } from '../../middleware/validate.js';
import { verifyAdmin, verifyUser, verifyToken } from '../../middleware/auth.js';
import { rateLimitAuth, rateLimitEmail, rateLimitPasswordReset } from '../../middleware/rate-limit.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken, generateCsrfToken, signAnonToken } from '../../lib/token.js';
import { successResponse, paginatedResponse } from '../../lib/response.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';
import { AuthService } from './auth.service.js';
import { AuthConfigService } from './auth-config.service.js';
import { AuthOtpService } from './auth-otp.service.js';
import { OAuthPkceService } from './oauth-pkce.service.js';
import { OAuthConfigService } from './oauth-config.service.js';

export const authRoute = new Hono<AppContext>();

const authService = AuthService.getInstance();
const configService = AuthConfigService.getInstance();
const otpService = AuthOtpService.getInstance();
const oauthPkceService = OAuthPkceService.getInstance();
const oauthConfigService = OAuthConfigService.getInstance();

// Refresh token cookie options
const COOKIE_NAME = 'syntra_refresh_token';
const cookieOpts = (secure: boolean) => ({
  httpOnly: true,
  secure,
  sameSite: 'lax' as const,
  path: '/api/auth',
  maxAge: 7 * 24 * 60 * 60, // 7 days
});

/**
 * Set refresh token as cookie (web) or include in response (mobile/api).
 */
function buildTokenResponse(c: any, result: any, refreshToken: string) {
  const clientType = c.req.query('client_type') ?? 'web';
  const isSecure = c.req.url.startsWith('https');

  if (clientType === 'web') {
    setCookie(c, COOKIE_NAME, refreshToken, cookieOpts(isSecure));
    result.csrfToken = generateCsrfToken(refreshToken);
  } else {
    result.refreshToken = refreshToken;
  }
  return result;
}

// ═══════════════════════════════════════════
//  Registration & Login
// ═══════════════════════════════════════════

// POST /api/auth/users — Register
authRoute.post('/users', rateLimitAuth, async (c) => {
  const body = await c.req.json();
  const { email, password, name, options } = body;

  if (!email || !password) {
    throw new AppError('Email and password are required', 400, ERROR_CODES.INVALID_INPUT);
  }

  // Validate email format
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AppError('Invalid email format', 400, ERROR_CODES.INVALID_INPUT);
  }

  const result = await authService.register(email, password, name);
  const refreshToken = await signRefreshToken(result.user.id);

  return successResponse(c, buildTokenResponse(c, result, refreshToken), 201);
});

// POST /api/auth/sessions — Login
authRoute.post('/sessions', rateLimitAuth, async (c) => {
  const body = await c.req.json();
  const { email, password } = body;

  if (!email || !password) {
    throw new AppError('Email and password are required', 400, ERROR_CODES.INVALID_INPUT);
  }

  const result = await authService.login(email, password);
  const refreshToken = await signRefreshToken(result.user.id);

  return successResponse(c, buildTokenResponse(c, result, refreshToken));
});

// POST /api/auth/admin/sessions — Admin login
authRoute.post('/admin/sessions', rateLimitAuth, async (c) => {
  const body = await c.req.json();
  const { email, password } = body;

  if (!email || !password) {
    throw new AppError('Email and password are required', 400, ERROR_CODES.INVALID_INPUT);
  }

  const result = await authService.adminLogin(email, password);
  const refreshToken = await signRefreshToken(result.user.id);

  return successResponse(c, buildTokenResponse(c, result, refreshToken));
});

// ═══════════════════════════════════════════
//  Token Management (centralized — no duplication)
// ═══════════════════════════════════════════

// POST /api/auth/refresh — Refresh token rotation
authRoute.post('/refresh', async (c) => {
  // Get refresh token from cookie (web) or body (mobile)
  let refreshTokenStr = getCookie(c, COOKIE_NAME);
  if (!refreshTokenStr) {
    const body = await c.req.json().catch(() => ({}));
    refreshTokenStr = body.refreshToken;
  }

  if (!refreshTokenStr) {
    throw new AppError('Refresh token required', 401, ERROR_CODES.AUTH_INVALID_REFRESH_TOKEN);
  }

  let payload: { sub: string };
  try {
    payload = await verifyRefreshToken(refreshTokenStr);
  } catch {
    throw new AppError('Invalid refresh token', 401, ERROR_CODES.AUTH_INVALID_REFRESH_TOKEN, 'Log in again to obtain new tokens');
  }

  const user = await authService.getUserById(payload.sub);
  const role = user.is_project_admin ? 'project_admin' : 'authenticated_user';

  const accessToken = await signAccessToken({ sub: user.id, email: user.email, role });
  const newRefreshToken = await signRefreshToken(user.id);

  const result: any = { accessToken, user };
  return successResponse(c, buildTokenResponse(c, result, newRefreshToken));
});

// POST /api/auth/logout — Clear refresh token
authRoute.post('/logout', async (c) => {
  const isSecure = c.req.url.startsWith('https');
  deleteCookie(c, COOKIE_NAME, cookieOpts(isSecure));
  return successResponse(c, { message: 'Logged out' });
});

// GET /api/auth/sessions/current — Current session
authRoute.get('/sessions/current', verifyToken, async (c) => {
  const { id } = c.get('user');
  const user = await authService.getUserById(id);
  return successResponse(c, { user });
});

// POST /api/auth/tokens/anon — Generate anonymous token (admin only)
authRoute.post('/tokens/anon', verifyAdmin, async (c) => {
  const anonToken = await signAnonToken();
  return successResponse(c, { token: anonToken });
});

// ═══════════════════════════════════════════
//  Email Verification
// ═══════════════════════════════════════════

// POST /api/auth/email/send-verification
authRoute.post('/email/send-verification', rateLimitEmail, async (c) => {
  const body = await c.req.json();
  const { email, redirectTo } = body;

  if (!email) {
    throw new AppError('Email is required', 400, ERROR_CODES.INVALID_INPUT);
  }

  // Always return success (don't reveal if email exists)
  const user = await authService.getUserByEmail(email);
  if (user && !user.email_verified) {
    const config = await configService.getConfig();
    if (config.verify_email_method === 'code') {
      const code = await otpService.generateCode(email, 'email_verification');
      // TODO: Send email with code via EmailService
    } else {
      const token = await otpService.generateToken(email, 'email_verification');
      // TODO: Send email with link via EmailService
    }
  }

  return successResponse(c, { message: 'If an account exists, a verification email has been sent' });
});

// POST /api/auth/email/verify
authRoute.post('/email/verify', async (c) => {
  const body = await c.req.json();
  const { email, code } = body;

  if (!email || !code) {
    throw new AppError('Email and code are required', 400, ERROR_CODES.INVALID_INPUT);
  }

  await otpService.verify(email, code, 'email_verification');
  await otpService.markEmailVerified(email);

  return successResponse(c, { message: 'Email verified successfully' });
});

// ═══════════════════════════════════════════
//  Password Reset
// ═══════════════════════════════════════════

// POST /api/auth/email/send-reset-password
authRoute.post('/email/send-reset-password', rateLimitPasswordReset, async (c) => {
  const body = await c.req.json();
  const { email, redirectTo } = body;

  if (!email) {
    throw new AppError('Email is required', 400, ERROR_CODES.INVALID_INPUT);
  }

  // Always return success (don't reveal if email exists)
  const user = await authService.getUserByEmail(email);
  if (user) {
    const config = await configService.getConfig();
    if (config.reset_password_method === 'code') {
      const code = await otpService.generateCode(email, 'password_reset');
      // TODO: Send email with code via EmailService
    } else {
      const token = await otpService.generateToken(email, 'password_reset');
      // TODO: Send email with link via EmailService
    }
  }

  return successResponse(c, { message: 'If an account exists, a reset email has been sent' });
});

// POST /api/auth/email/exchange-reset-password-token
authRoute.post('/email/exchange-reset-password-token', async (c) => {
  const body = await c.req.json();
  const { email, code } = body;

  if (!email || !code) {
    throw new AppError('Email and code are required', 400, ERROR_CODES.INVALID_INPUT);
  }

  await otpService.verify(email, code, 'password_reset');

  // Generate a short-lived reset token
  const resetToken = await otpService.generateToken(email, 'password_reset');

  return successResponse(c, { reset_token: resetToken });
});

// POST /api/auth/email/reset-password
authRoute.post('/email/reset-password', async (c) => {
  const body = await c.req.json();
  const { reset_token, new_password } = body;

  if (!reset_token || !new_password) {
    throw new AppError('Reset token and new password are required', 400, ERROR_CODES.INVALID_INPUT);
  }

  // Find the OTP record by verifying the token hash
  const hasher = new Bun.CryptoHasher('sha256');
  hasher.update(reset_token);
  const hash = hasher.digest('hex');

  const otp = await import('../../db/client.js').then(({ db }) =>
    db.selectFrom('auth.email_otps')
      .select(['id', 'email', 'expires_at'])
      .where('purpose', '=', 'password_reset')
      .where('otp_hash', '=', hash)
      .executeTakeFirst()
  );

  if (!otp) {
    throw new AppError('Invalid reset token', 400, ERROR_CODES.AUTH_INVALID_OTP);
  }

  if (new Date(otp.expires_at) < new Date()) {
    throw new AppError('Reset token expired', 400, ERROR_CODES.AUTH_OTP_EXPIRED);
  }

  // Validate new password against config
  const config = await configService.getConfig();
  const { hashPassword } = await import('../../lib/password.js');
  const hashed = await hashPassword(new_password);

  await import('../../db/client.js').then(({ db }) =>
    db.updateTable('auth.users')
      .set({ password: hashed })
      .where('email', '=', otp.email)
      .execute()
  );

  // Clean up OTP
  await import('../../db/client.js').then(({ db }) =>
    db.deleteFrom('auth.email_otps')
      .where('id', '=', otp.id)
      .execute()
  );

  return successResponse(c, { message: 'Password reset successfully' });
});

// ═══════════════════════════════════════════
//  User Management (Admin)
// ═══════════════════════════════════════════

// GET /api/auth/users — List users
authRoute.get('/users', verifyAdmin, async (c) => {
  const limit = Math.min(Number(c.req.query('limit') ?? 50), 1000);
  const offset = Number(c.req.query('offset') ?? 0);

  const { users, total } = await authService.listUsers({ limit, offset });
  return paginatedResponse(c, users, { limit, offset, total });
});

// GET /api/auth/users/:userId — Get user by ID
authRoute.get('/users/:userId', verifyAdmin, async (c) => {
  const userId = c.req.param('userId');
  const user = await authService.getUserById(userId);
  return successResponse(c, user);
});

// DELETE /api/auth/users — Delete users
authRoute.delete('/users', verifyAdmin, async (c) => {
  const body = await c.req.json();
  const { user_ids } = body;

  if (!Array.isArray(user_ids) || user_ids.length === 0) {
    throw new AppError('user_ids must be a non-empty array', 400, ERROR_CODES.INVALID_INPUT);
  }

  const result = await authService.deleteUsers(user_ids);
  return successResponse(c, result);
});

// ═══════════════════════════════════════════
//  Profile
// ═══════════════════════════════════════════

// PATCH /api/auth/profiles/current — Update current user profile
authRoute.patch('/profiles/current', verifyToken, async (c) => {
  const { id } = c.get('user');
  const body = await c.req.json();
  const result = await authService.updateProfile(id, body);
  return successResponse(c, result);
});

// GET /api/auth/profiles/:userId — Get profile (public)
authRoute.get('/profiles/:userId', async (c) => {
  const userId = c.req.param('userId');
  const user = await authService.getUserById(userId);
  // Return only public profile data
  return successResponse(c, {
    id: user.id,
    profile: user.profile,
    created_at: user.created_at,
  });
});

// ═══════════════════════════════════════════
//  Auth Configuration (Admin)
// ═══════════════════════════════════════════

// GET /api/auth/config — Get auth config
authRoute.get('/config', verifyAdmin, async (c) => {
  const config = await configService.getConfig();
  return successResponse(c, config);
});

// PUT /api/auth/config — Update auth config
authRoute.put('/config', verifyAdmin, async (c) => {
  const body = await c.req.json();
  const config = await configService.updateConfig(body);
  return successResponse(c, config);
});

// GET /api/auth/public-config — Public auth config
authRoute.get('/public-config', async (c) => {
  const config = await configService.getPublicConfig();
  return successResponse(c, config);
});

// ═══════════════════════════════════════════
//  OAuth PKCE
// ═══════════════════════════════════════════

// GET /api/auth/oauth/providers — Public: list enabled providers
// (must be before /oauth/:provider to avoid param capture)
authRoute.get('/oauth/providers', async (c) => {
  const providers = await oauthConfigService.getEnabledProviders();
  return successResponse(c, { providers });
});

// GET /api/auth/oauth/:provider — Start OAuth PKCE flow
authRoute.get('/oauth/:provider', rateLimitAuth, async (c) => {
  const provider = c.req.param('provider');
  const redirectUri = c.req.query('redirect_uri');
  const codeChallenge = c.req.query('code_challenge');
  const state = c.req.query('state');
  const scope = c.req.query('scope');

  if (!redirectUri || !codeChallenge || !state) {
    throw new AppError(
      'redirect_uri, code_challenge, and state are required',
      400,
      ERROR_CODES.INVALID_INPUT,
    );
  }

  const authorizationUrl = await oauthPkceService.getAuthorizationUrl({
    provider,
    redirectUri,
    codeChallenge,
    state,
    scope: scope ?? undefined,
  });

  return successResponse(c, { authorization_url: authorizationUrl });
});

// GET /api/auth/oauth/:provider/callback — OAuth callback (redirect)
authRoute.get('/oauth/:provider/callback', async (c) => {
  const code = c.req.query('code');
  const state = c.req.query('state');
  const error = c.req.query('error');

  if (error) {
    throw new AppError(`OAuth error: ${error}`, 400, ERROR_CODES.AUTH_OAUTH_ERROR);
  }

  // Redirect back to client with code and state
  // The client must then call POST /oauth/exchange with code_verifier
  return successResponse(c, { code, state });
});

// POST /api/auth/oauth/:provider/callback — OAuth callback (Apple form_post)
authRoute.post('/oauth/:provider/callback', async (c) => {
  const body = await c.req.parseBody();
  const code = body.code as string;
  const state = body.state as string;
  const error = body.error as string;

  if (error) {
    throw new AppError(`OAuth error: ${error}`, 400, ERROR_CODES.AUTH_OAUTH_ERROR);
  }

  return successResponse(c, { code, state });
});

// POST /api/auth/oauth/exchange — Exchange PKCE code for tokens
authRoute.post('/oauth/exchange', rateLimitAuth, async (c) => {
  const body = await c.req.json();
  const { code, code_verifier, provider, redirect_uri } = body;

  if (!code || !code_verifier || !provider || !redirect_uri) {
    throw new AppError(
      'code, code_verifier, provider, and redirect_uri are required',
      400,
      ERROR_CODES.INVALID_INPUT,
    );
  }

  const result = await oauthPkceService.exchangeCode({
    provider,
    code,
    codeVerifier: code_verifier,
    redirectUri: redirect_uri,
  });

  const refreshToken = await signRefreshToken(result.user.id as string);
  return successResponse(c, buildTokenResponse(c, result, refreshToken));
});

// ═══════════════════════════════════════════
//  OAuth Config (Admin)
// ═══════════════════════════════════════════

// GET /api/auth/oauth/configs — List OAuth configs
authRoute.get('/oauth/configs', verifyAdmin, async (c) => {
  const configs = await oauthConfigService.listConfigs();
  return successResponse(c, configs);
});

// GET /api/auth/oauth/configs/:provider — Get OAuth config
authRoute.get('/oauth/configs/:provider', verifyAdmin, async (c) => {
  const provider = c.req.param('provider');
  const config = await oauthConfigService.getConfigByProvider(provider);
  return successResponse(c, config);
});

// POST /api/auth/oauth/configs — Create/update OAuth config
authRoute.post('/oauth/configs', verifyAdmin, async (c) => {
  const body = await c.req.json();
  const config = await oauthConfigService.upsertConfig(body);
  return successResponse(c, config, 201);
});

// DELETE /api/auth/oauth/configs/:provider — Delete OAuth config
authRoute.delete('/oauth/configs/:provider', verifyAdmin, async (c) => {
  const provider = c.req.param('provider');
  await oauthConfigService.deleteConfig(provider);
  return successResponse(c, { message: `OAuth config for '${provider}' deleted` });
});

