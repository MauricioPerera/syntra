import { BaseOAuthProvider, type OAuthUserProfile } from './base.provider.js';

export class DiscordProvider extends BaseOAuthProvider {
  get providerName() { return 'discord'; }
  get defaultAuthUrl() { return 'https://discord.com/api/oauth2/authorize'; }
  get defaultTokenUrl() { return 'https://discord.com/api/oauth2/token'; }
  get defaultScope() { return 'identify email'; }

  async getUserProfile(accessToken: string): Promise<OAuthUserProfile> {
    const res = await fetch('https://discord.com/api/users/@me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) throw new Error(`Discord userinfo failed: ${res.status}`);
    const data: any = await res.json();

    const avatarUrl = data.avatar
      ? `https://cdn.discordapp.com/avatars/${data.id}/${data.avatar}.png`
      : null;

    return {
      provider_account_id: data.id,
      email: data.email ?? null,
      name: data.global_name ?? data.username ?? null,
      avatar_url: avatarUrl,
      raw: data,
    };
  }
}
