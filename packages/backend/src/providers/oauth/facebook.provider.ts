import { BaseOAuthProvider, type OAuthUserProfile } from './base.provider.js';

const API_VERSION = 'v18.0';

export class FacebookProvider extends BaseOAuthProvider {
  get providerName() { return 'facebook'; }
  get defaultAuthUrl() { return `https://www.facebook.com/${API_VERSION}/dialog/oauth`; }
  get defaultTokenUrl() { return `https://graph.facebook.com/${API_VERSION}/oauth/access_token`; }
  get defaultScope() { return 'email public_profile'; }

  async getUserProfile(accessToken: string): Promise<OAuthUserProfile> {
    const res = await fetch(
      `https://graph.facebook.com/${API_VERSION}/me?fields=id,name,email,picture.type(large)`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );

    if (!res.ok) throw new Error(`Facebook userinfo failed: ${res.status}`);
    const data: any = await res.json();

    return {
      provider_account_id: data.id,
      email: data.email ?? null,
      name: data.name ?? null,
      avatar_url: data.picture?.data?.url ?? null,
      raw: data,
    };
  }
}
