import { BaseOAuthProvider, type OAuthUserProfile } from './base.provider.js';

export class GoogleProvider extends BaseOAuthProvider {
  get providerName() { return 'google'; }
  get defaultAuthUrl() { return 'https://accounts.google.com/o/oauth2/v2/auth'; }
  get defaultTokenUrl() { return 'https://oauth2.googleapis.com/token'; }
  get defaultScope() { return 'openid email profile'; }

  protected addExtraAuthParams(url: URL): void {
    url.searchParams.set('access_type', 'offline');
    url.searchParams.set('prompt', 'consent');
  }

  async getUserProfile(accessToken: string): Promise<OAuthUserProfile> {
    const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) throw new Error(`Google userinfo failed: ${res.status}`);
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
