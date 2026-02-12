import { db } from '../../db/client.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';
import { signAccessToken, signRefreshToken } from '../../lib/token.js';
import { OAuthConfigService } from './oauth-config.service.js';
import type { OAuthUserProfile } from '../../providers/oauth/base.provider.js';

export class OAuthPkceService {
  private static instance: OAuthPkceService;
  private oauthConfigService = OAuthConfigService.getInstance();

  static getInstance(): OAuthPkceService {
    if (!OAuthPkceService.instance) {
      OAuthPkceService.instance = new OAuthPkceService();
    }
    return OAuthPkceService.instance;
  }

  /**
   * Generate PKCE authorization URL for a provider.
   */
  async getAuthorizationUrl(params: {
    provider: string;
    redirectUri: string;
    codeChallenge: string;
    state: string;
    scope?: string;
  }): Promise<string> {
    const oauthProvider = await this.oauthConfigService.getProvider(params.provider);

    return oauthProvider.getAuthorizationUrl({
      state: params.state,
      codeChallenge: params.codeChallenge,
      redirectUri: params.redirectUri,
      scope: params.scope,
    });
  }

  /**
   * Exchange authorization code for tokens using PKCE.
   * Creates or links user account.
   */
  async exchangeCode(params: {
    provider: string;
    code: string;
    codeVerifier: string;
    redirectUri: string;
  }): Promise<{
    accessToken: string;
    user: Record<string, unknown>;
  }> {
    const oauthProvider = await this.oauthConfigService.getProvider(params.provider);

    // Exchange code for tokens with the OAuth provider
    const tokenResponse = await oauthProvider.exchangeCode({
      code: params.code,
      codeVerifier: params.codeVerifier,
      redirectUri: params.redirectUri,
    });

    // Get user profile from the provider
    const profile = await oauthProvider.getUserProfile(
      tokenResponse.access_token,
      tokenResponse.id_token,
    );

    // Find or create user
    const user = await this.findOrCreateUser(params.provider, profile);

    const role = user.is_project_admin ? 'project_admin' : 'authenticated_user';
    const accessToken = await signAccessToken({
      sub: user.id,
      email: user.email,
      role,
    });

    return {
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        email_verified: user.email_verified,
        is_project_admin: user.is_project_admin,
        profile: user.profile,
        created_at: user.created_at,
      },
    };
  }

  /**
   * Find existing user by provider link or email, or create new.
   */
  private async findOrCreateUser(
    providerName: string,
    profile: OAuthUserProfile,
  ) {
    // 1. Check if user already linked to this provider
    const existingLink = await db
      .selectFrom('auth.user_providers')
      .select('user_id')
      .where('provider', '=', providerName)
      .where('provider_account_id', '=', profile.provider_account_id)
      .executeTakeFirst();

    if (existingLink) {
      // Update provider data
      await db
        .updateTable('auth.user_providers')
        .set({ provider_data: profile.raw })
        .where('provider', '=', providerName)
        .where('provider_account_id', '=', profile.provider_account_id)
        .execute();

      return db
        .selectFrom('auth.users')
        .selectAll()
        .where('id', '=', existingLink.user_id)
        .executeTakeFirstOrThrow();
    }

    // 2. If provider gives email, check if user exists with that email
    if (profile.email) {
      const existingUser = await db
        .selectFrom('auth.users')
        .selectAll()
        .where('email', '=', profile.email.toLowerCase())
        .executeTakeFirst();

      if (existingUser) {
        // Link this provider to existing user
        await db
          .insertInto('auth.user_providers')
          .values({
            user_id: existingUser.id,
            provider: providerName,
            provider_account_id: profile.provider_account_id,
            provider_data: profile.raw,
          })
          .execute();

        // Mark email as verified (OAuth provider verified it)
        if (!existingUser.email_verified) {
          await db
            .updateTable('auth.users')
            .set({ email_verified: true })
            .where('id', '=', existingUser.id)
            .execute();
        }

        return { ...existingUser, email_verified: true };
      }
    }

    // 3. Create new user
    const email = profile.email?.toLowerCase() ?? `${providerName}_${profile.provider_account_id}@oauth.syntra.local`;

    const newUser = await db
      .insertInto('auth.users')
      .values({
        email,
        password: null, // OAuth users don't have passwords
        email_verified: !!profile.email, // Verified if provider gave email
        profile: {
          name: profile.name,
          avatar_url: profile.avatar_url,
        },
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    // Link provider
    await db
      .insertInto('auth.user_providers')
      .values({
        user_id: newUser.id,
        provider: providerName,
        provider_account_id: profile.provider_account_id,
        provider_data: profile.raw,
      })
      .execute();

    return newUser;
  }
}
