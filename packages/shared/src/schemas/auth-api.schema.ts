import { z } from 'zod';
import { emailSchema, passwordSchema, profileUpdateSchema, oauthProviderSchema } from './auth.schema.js';

// ── Registration ──
export const createUserRequestSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  name: z.string().min(1).max(255).optional(),
  options: z.object({
    redirectTo: z.string().optional(),
  }).optional(),
});

// ── Login ──
export const createSessionRequestSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

// ── ID Token sign-in (Google One Tap) ──
export const idTokenRequestSchema = z.object({
  id_token: z.string().min(1),
  provider: z.literal('google'),
});

// ── Admin login ──
export const adminSessionRequestSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

// ── Email verification ──
export const sendVerificationRequestSchema = z.object({
  email: emailSchema,
  redirectTo: z.string().url().optional(),
});

export const verifyEmailRequestSchema = z.object({
  email: emailSchema,
  code: z.string().min(1),
});

// ── Password reset ──
export const sendPasswordResetRequestSchema = z.object({
  email: emailSchema,
  redirectTo: z.string().url().optional(),
});

export const exchangeResetTokenRequestSchema = z.object({
  email: emailSchema,
  code: z.string().min(1),
});

export const resetPasswordRequestSchema = z.object({
  reset_token: z.string().min(1),
  new_password: passwordSchema,
});

// ── Profile ──
export const updateProfileRequestSchema = profileUpdateSchema;

// ── OAuth ──
export const oauthExchangeRequestSchema = z.object({
  code: z.string().min(1),
  code_verifier: z.string().min(1),
  provider: oauthProviderSchema,
  redirect_uri: z.string().url(),
});

export const createOAuthConfigRequestSchema = z.object({
  provider: oauthProviderSchema,
  client_id: z.string().min(1),
  client_secret: z.string().optional(),
  use_shared_key: z.boolean().default(false),
  scope: z.string().optional(),
  redirect_url: z.string().url().optional(),
  enabled: z.boolean().default(true),
});

export const updateOAuthConfigRequestSchema = createOAuthConfigRequestSchema.partial().omit({ provider: true });

// ── Auth config update ──
export const updateAuthConfigRequestSchema = z.object({
  verify_email_method: z.enum(['code', 'link']).optional(),
  reset_password_method: z.enum(['code', 'link']).optional(),
  sign_in_redirect_to: z.string().url().nullable().optional(),
  require_email_verification: z.boolean().optional(),
  password_min_length: z.number().min(4).max(128).optional(),
  require_number: z.boolean().optional(),
  require_lowercase: z.boolean().optional(),
  require_uppercase: z.boolean().optional(),
  require_special_char: z.boolean().optional(),
  session_timeout: z.number().min(60).max(86400 * 30).optional(),
});

// ── Delete users ──
export const deleteUsersRequestSchema = z.object({
  user_ids: z.array(z.string().uuid()).min(1),
});

// Types
export type CreateUserRequest = z.infer<typeof createUserRequestSchema>;
export type CreateSessionRequest = z.infer<typeof createSessionRequestSchema>;
export type IdTokenRequest = z.infer<typeof idTokenRequestSchema>;
export type AdminSessionRequest = z.infer<typeof adminSessionRequestSchema>;
export type SendVerificationRequest = z.infer<typeof sendVerificationRequestSchema>;
export type VerifyEmailRequest = z.infer<typeof verifyEmailRequestSchema>;
export type SendPasswordResetRequest = z.infer<typeof sendPasswordResetRequestSchema>;
export type ExchangeResetTokenRequest = z.infer<typeof exchangeResetTokenRequestSchema>;
export type ResetPasswordRequest = z.infer<typeof resetPasswordRequestSchema>;
export type UpdateProfileRequest = z.infer<typeof updateProfileRequestSchema>;
export type OAuthExchangeRequest = z.infer<typeof oauthExchangeRequestSchema>;
export type CreateOAuthConfigRequest = z.infer<typeof createOAuthConfigRequestSchema>;
export type UpdateOAuthConfigRequest = z.infer<typeof updateOAuthConfigRequestSchema>;
export type UpdateAuthConfigRequest = z.infer<typeof updateAuthConfigRequestSchema>;
export type DeleteUsersRequest = z.infer<typeof deleteUsersRequestSchema>;
