import { BaseOAuthProvider, type OAuthUserProfile } from './base.provider.js';

export class LinkedinProvider extends BaseOAuthProvider {
  get providerName() { return 'linkedin'; }
  get defaultAuthUrl() { return 'https://www.linkedin.com/oauth/v2/authorization'; }
  get defaultTokenUrl() { return 'https://www.linkedin.com/oauth/v2/accessToken'; }
  get defaultScope() { return 'openid email profile'; }

  async getUserProfile(accessToken: string): Promise<OAuthUserProfile> {
    const res = await fetch('https://api.linkedin.com/v2/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) throw new Error(`LinkedIn userinfo failed: ${res.status}`);
    const data: any = await res.json();

    return {
      provider_account_id: data.sub,
      email: data.email ?? null,
      name: data.name ?? null,
      avatar_url: data.picture ?? null,
      raw: data,
    };
  }
}
