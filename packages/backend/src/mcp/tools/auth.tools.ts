import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { withUsageTracking, toolResult } from '../middleware.js';
import { AuthService } from '../../modules/auth/auth.service.js';
import { AuthConfigService } from '../../modules/auth/auth-config.service.js';
import { AuthOtpService } from '../../modules/auth/auth-otp.service.js';
import { OAuthConfigService } from '../../modules/auth/oauth-config.service.js';

export function registerAuthTools(server: McpServer) {
  const authService = AuthService.getInstance();
  const configService = AuthConfigService.getInstance();
  const otpService = AuthOtpService.getInstance();
  const oauthService = OAuthConfigService.getInstance();

  server.tool(
    'auth_register',
    'Register a new user with email and password',
    {
      email: z.string().describe('User email address'),
      password: z.string().describe('User password'),
      name: z.string().optional().describe('Display name'),
    },
    (args) => withUsageTracking('auth_register', async () => {
      const result = await authService.register(args.email, args.password, args.name);
      return toolResult(result);
    }),
  );

  server.tool(
    'auth_login',
    'Sign in a user with email and password',
    {
      email: z.string().describe('User email address'),
      password: z.string().describe('User password'),
    },
    (args) => withUsageTracking('auth_login', async () => {
      const result = await authService.login(args.email, args.password);
      return toolResult(result);
    }),
  );

  server.tool(
    'auth_admin_login',
    'Sign in as a project admin',
    {
      email: z.string().describe('Admin email address'),
      password: z.string().describe('Admin password'),
    },
    (args) => withUsageTracking('auth_admin_login', async () => {
      const result = await authService.adminLogin(args.email, args.password);
      return toolResult(result);
    }),
  );

  server.tool(
    'auth_get_user_by_id',
    'Get a user by their ID',
    {
      user_id: z.string().describe('User UUID'),
    },
    (args) => withUsageTracking('auth_get_user_by_id', async () => {
      const result = await authService.getUserById(args.user_id);
      return toolResult(result);
    }),
  );

  server.tool(
    'auth_get_user_by_email',
    'Get a user by their email address',
    {
      email: z.string().describe('User email address'),
    },
    (args) => withUsageTracking('auth_get_user_by_email', async () => {
      const result = await authService.getUserByEmail(args.email);
      return toolResult(result);
    }),
  );

  server.tool(
    'auth_list_users',
    'List all users with pagination',
    {
      limit: z.number().optional().describe('Max results (default 50)'),
      offset: z.number().optional().describe('Offset for pagination'),
    },
    (args) => withUsageTracking('auth_list_users', async () => {
      const result = await authService.listUsers({
        limit: args.limit ?? 50,
        offset: args.offset ?? 0,
      });
      return toolResult(result);
    }),
  );

  server.tool(
    'auth_update_profile',
    'Update a user profile',
    {
      user_id: z.string().describe('User UUID'),
      profile: z.record(z.string(), z.unknown()).describe('Profile fields to update (key-value pairs)'),
    },
    (args) => withUsageTracking('auth_update_profile', async () => {
      const result = await authService.updateProfile(args.user_id, args.profile as Record<string, unknown>);
      return toolResult(result);
    }),
  );

  server.tool(
    'auth_delete_users',
    'Delete one or more users by ID',
    {
      user_ids: z.array(z.string()).describe('Array of user UUIDs to delete'),
    },
    (args) => withUsageTracking('auth_delete_users', async () => {
      const result = await authService.deleteUsers(args.user_ids);
      return toolResult(result);
    }),
  );

  // ── Auth Config ──

  server.tool(
    'auth_get_config',
    'Get the full auth configuration (admin)',
    {},
    () => withUsageTracking('auth_get_config', async () => {
      const result = await configService.getConfig();
      return toolResult(result);
    }),
  );

  server.tool(
    'auth_get_public_config',
    'Get public-facing auth config (password rules, etc.)',
    {},
    () => withUsageTracking('auth_get_public_config', async () => {
      const result = await configService.getPublicConfig();
      return toolResult(result);
    }),
  );

  server.tool(
    'auth_update_config',
    'Update auth configuration settings',
    {
      verify_email_method: z.string().optional().describe('Email verification method'),
      reset_password_method: z.string().optional().describe('Password reset method'),
      sign_in_redirect_to: z.string().optional().describe('Post-sign-in redirect URL'),
      require_email_verification: z.boolean().optional().describe('Require email verification'),
      password_min_length: z.number().optional().describe('Minimum password length'),
      require_number: z.boolean().optional().describe('Require number in password'),
      require_lowercase: z.boolean().optional().describe('Require lowercase in password'),
      require_uppercase: z.boolean().optional().describe('Require uppercase in password'),
      require_special_char: z.boolean().optional().describe('Require special char in password'),
      session_timeout: z.number().optional().describe('Session timeout in seconds'),
    },
    (args) => withUsageTracking('auth_update_config', async () => {
      const updates: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(args)) {
        if (v !== undefined) updates[k] = v;
      }
      const result = await configService.updateConfig(updates);
      return toolResult(result);
    }),
  );

  // ── OTP ──

  server.tool(
    'auth_generate_otp_code',
    'Generate a 6-digit OTP code for email verification or password reset',
    {
      email: z.string().describe('User email'),
      purpose: z.enum(['email_verification', 'password_reset']).describe('OTP purpose'),
    },
    (args) => withUsageTracking('auth_generate_otp_code', async () => {
      const code = await otpService.generateCode(args.email, args.purpose);
      return toolResult({ code });
    }),
  );

  server.tool(
    'auth_generate_otp_token',
    'Generate a long-form OTP token (for magic links)',
    {
      email: z.string().describe('User email'),
      purpose: z.enum(['email_verification', 'password_reset']).describe('OTP purpose'),
    },
    (args) => withUsageTracking('auth_generate_otp_token', async () => {
      const token = await otpService.generateToken(args.email, args.purpose);
      return toolResult({ token });
    }),
  );

  server.tool(
    'auth_verify_otp',
    'Verify an OTP code or token',
    {
      email: z.string().describe('User email'),
      code_or_token: z.string().describe('The OTP code or token to verify'),
      purpose: z.enum(['email_verification', 'password_reset']).describe('OTP purpose'),
    },
    (args) => withUsageTracking('auth_verify_otp', async () => {
      const valid = await otpService.verify(args.email, args.code_or_token, args.purpose);
      return toolResult({ valid });
    }),
  );

  server.tool(
    'auth_mark_email_verified',
    'Manually mark a user email as verified',
    {
      email: z.string().describe('User email to mark as verified'),
    },
    (args) => withUsageTracking('auth_mark_email_verified', async () => {
      await otpService.markEmailVerified(args.email);
      return toolResult({ success: true });
    }),
  );

  // ── OAuth Config ──

  server.tool(
    'auth_list_oauth_configs',
    'List all configured OAuth providers',
    {},
    () => withUsageTracking('auth_list_oauth_configs', async () => {
      const result = await oauthService.listConfigs();
      return toolResult(result);
    }),
  );

  server.tool(
    'auth_upsert_oauth_config',
    'Create or update an OAuth provider config',
    {
      provider: z.string().describe('Provider name (google, github, discord, etc.)'),
      client_id: z.string().describe('OAuth client ID'),
      client_secret: z.string().optional().describe('OAuth client secret'),
      use_shared_key: z.boolean().optional().describe('Use shared key'),
      scope: z.string().optional().describe('OAuth scopes'),
      redirect_url: z.string().optional().describe('OAuth redirect URL'),
      enabled: z.boolean().optional().describe('Enable this provider'),
    },
    (args) => withUsageTracking('auth_upsert_oauth_config', async () => {
      const result = await oauthService.upsertConfig(args);
      return toolResult(result);
    }),
  );

  server.tool(
    'auth_delete_oauth_config',
    'Delete an OAuth provider config',
    {
      provider: z.string().describe('Provider name to delete'),
    },
    (args) => withUsageTracking('auth_delete_oauth_config', async () => {
      await oauthService.deleteConfig(args.provider);
      return toolResult({ success: true });
    }),
  );
}
