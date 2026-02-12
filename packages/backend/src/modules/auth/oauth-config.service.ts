import { db } from '../../db/client.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';
import type { BaseOAuthProvider, OAuthProviderConfig } from '../../providers/oauth/base.provider.js';
import { GoogleProvider } from '../../providers/oauth/google.provider.js';
import { GithubProvider } from '../../providers/oauth/github.provider.js';
import { DiscordProvider } from '../../providers/oauth/discord.provider.js';
import { MicrosoftProvider } from '../../providers/oauth/microsoft.provider.js';
import { LinkedinProvider } from '../../providers/oauth/linkedin.provider.js';
import { AppleProvider } from '../../providers/oauth/apple.provider.js';
import { XProvider } from '../../providers/oauth/x.provider.js';
import { FacebookProvider } from '../../providers/oauth/facebook.provider.js';
import { InstagramProvider } from '../../providers/oauth/instagram.provider.js';
import { TiktokProvider } from '../../providers/oauth/tiktok.provider.js';
import { SpotifyProvider } from '../../providers/oauth/spotify.provider.js';

const PROVIDER_MAP: Record<string, new (config: OAuthProviderConfig) => BaseOAuthProvider> = {
  google: GoogleProvider,
  github: GithubProvider,
  discord: DiscordProvider,
  microsoft: MicrosoftProvider,
  linkedin: LinkedinProvider,
  apple: AppleProvider,
  x: XProvider,
  facebook: FacebookProvider,
  instagram: InstagramProvider,
  tiktok: TiktokProvider,
  spotify: SpotifyProvider,
};

export class OAuthConfigService {
  private static instance: OAuthConfigService;

  static getInstance(): OAuthConfigService {
    if (!OAuthConfigService.instance) {
      OAuthConfigService.instance = new OAuthConfigService();
    }
    return OAuthConfigService.instance;
  }

  /**
   * Get an initialized OAuth provider by name.
   */
  async getProvider(providerName: string): Promise<BaseOAuthProvider> {
    const config = await db
      .selectFrom('auth.oauth_configs')
      .selectAll()
      .where('provider', '=', providerName)
      .where('enabled', '=', true)
      .executeTakeFirst();

    if (!config) {
      throw new AppError(
        `OAuth provider '${providerName}' is not configured or disabled`,
        400,
        ERROR_CODES.AUTH_PROVIDER_NOT_CONFIGURED,
        'Ask your admin to configure this OAuth provider',
      );
    }

    const ProviderClass = PROVIDER_MAP[providerName];
    if (!ProviderClass) {
      throw new AppError(
        `OAuth provider '${providerName}' is not supported`,
        400,
        ERROR_CODES.AUTH_PROVIDER_NOT_CONFIGURED,
      );
    }

    return new ProviderClass({
      clientId: config.client_id,
      clientSecret: config.client_secret,
      scope: config.scope,
      redirectUrl: config.redirect_url,
      authUrl: config.auth_url,
      tokenUrl: config.token_url,
    });
  }

  /**
   * List all OAuth configs (admin).
   */
  async listConfigs() {
    return db
      .selectFrom('auth.oauth_configs')
      .select(['id', 'provider', 'client_id', 'use_shared_key', 'scope', 'redirect_url', 'enabled', 'created_at'])
      .orderBy('provider', 'asc')
      .execute();
  }

  /**
   * Get a single OAuth config by provider name (admin).
   */
  async getConfigByProvider(providerName: string) {
    const config = await db
      .selectFrom('auth.oauth_configs')
      .select(['id', 'provider', 'client_id', 'use_shared_key', 'scope', 'redirect_url', 'auth_url', 'token_url', 'enabled', 'created_at'])
      .where('provider', '=', providerName)
      .executeTakeFirst();

    if (!config) {
      throw new AppError(`OAuth config for '${providerName}' not found`, 404, ERROR_CODES.NOT_FOUND);
    }

    return config;
  }

  /**
   * Create or update an OAuth config (admin).
   */
  async upsertConfig(data: {
    provider: string;
    client_id: string;
    client_secret?: string;
    use_shared_key?: boolean;
    scope?: string;
    redirect_url?: string;
    enabled?: boolean;
  }) {
    const existing = await db
      .selectFrom('auth.oauth_configs')
      .select('id')
      .where('provider', '=', data.provider)
      .executeTakeFirst();

    if (existing) {
      return db
        .updateTable('auth.oauth_configs')
        .set({
          client_id: data.client_id,
          client_secret: data.client_secret ?? null,
          use_shared_key: data.use_shared_key ?? false,
          scope: data.scope ?? null,
          redirect_url: data.redirect_url ?? null,
          enabled: data.enabled ?? true,
        })
        .where('id', '=', existing.id)
        .returningAll()
        .executeTakeFirstOrThrow();
    }

    return db
      .insertInto('auth.oauth_configs')
      .values({
        provider: data.provider,
        client_id: data.client_id,
        client_secret: data.client_secret ?? null,
        use_shared_key: data.use_shared_key ?? false,
        scope: data.scope ?? null,
        redirect_url: data.redirect_url ?? null,
        enabled: data.enabled ?? true,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  /**
   * Delete an OAuth config (admin).
   */
  async deleteConfig(providerName: string) {
    const result = await db
      .deleteFrom('auth.oauth_configs')
      .where('provider', '=', providerName)
      .executeTakeFirst();

    if (!result.numDeletedRows || result.numDeletedRows === 0n) {
      throw new AppError(`OAuth config for '${providerName}' not found`, 404, ERROR_CODES.NOT_FOUND);
    }
  }

  /**
   * Get public-facing list of enabled providers (for login UI).
   */
  async getEnabledProviders(): Promise<string[]> {
    const configs = await db
      .selectFrom('auth.oauth_configs')
      .select('provider')
      .where('enabled', '=', true)
      .execute();

    return configs.map((c) => c.provider);
  }
}
