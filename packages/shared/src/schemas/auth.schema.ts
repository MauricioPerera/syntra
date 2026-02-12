import { z } from 'zod';

// Email schema with normalization
export const emailSchema = z.string().email().toLowerCase().trim();

// Password schema (base - dynamic validation from config happens at runtime)
export const passwordSchema = z.string().min(1);

// User schema
export const userSchema = z.object({
  id: z.string().uuid(),
  email: emailSchema,
  email_verified: z.boolean(),
  is_project_admin: z.boolean(),
  is_anonymous: z.boolean(),
  profile: z.object({
    name: z.string().optional(),
    avatar_url: z.string().url().optional(),
  }).passthrough().default({}), // allow custom fields
  metadata: z.record(z.string(), z.unknown()).default({}),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
});

// Profile schema (for updates - strict, no passthrough)
export const profileUpdateSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  avatar_url: z.string().url().optional(),
}).strict();

// Auth config schema
export const authConfigSchema = z.object({
  id: z.string().uuid(),
  verify_email_method: z.enum(['code', 'link']),
  reset_password_method: z.enum(['code', 'link']),
  sign_in_redirect_to: z.string().url().nullable(),
  require_email_verification: z.boolean(),
  password_min_length: z.number().min(4).max(128),
  require_number: z.boolean(),
  require_lowercase: z.boolean(),
  require_uppercase: z.boolean(),
  require_special_char: z.boolean(),
  session_timeout: z.number().min(60).max(86400 * 30), // 1 min to 30 days
});

// OAuth provider names
export const oauthProviderSchema = z.enum([
  'google', 'github', 'discord', 'microsoft',
  'linkedin', 'apple', 'x', 'facebook',
  'instagram', 'tiktok', 'spotify',
]);

// OAuth config schema
export const oauthConfigSchema = z.object({
  id: z.string().uuid(),
  provider: oauthProviderSchema,
  client_id: z.string().min(1),
  client_secret: z.string().nullable(),
  use_shared_key: z.boolean(),
  scope: z.string().nullable(),
  redirect_url: z.string().url().nullable(),
  auth_url: z.string().url().nullable(),
  token_url: z.string().url().nullable(),
  enabled: z.boolean(),
});

// Types
export type User = z.infer<typeof userSchema>;
export type ProfileUpdate = z.infer<typeof profileUpdateSchema>;
export type AuthConfig = z.infer<typeof authConfigSchema>;
export type OAuthProvider = z.infer<typeof oauthProviderSchema>;
export type OAuthConfig = z.infer<typeof oauthConfigSchema>;
