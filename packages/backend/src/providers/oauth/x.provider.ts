import { BaseOAuthProvider, type OAuthUserProfile } from './base.provider.js';

export class XProvider extends BaseOAuthProvider {
  get providerName() { return 'x'; }
  get defaultAuthUrl() { return 'https://twitter.com/i/oauth2/authorize'; }
  get defaultTokenUrl() { return 'https://api.twitter.com/2/oauth2/token'; }
  get defaultScope() { return 'users.read tweet.read offline.access'; }

  async getUserProfile(accessToken: string): Promise<OAuthUserProfile> {
    const res = await fetch('https://api.twitter.com/2/users/me?user.fields=id,name,username,profile_image_url', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) throw new Error(`X userinfo failed: ${res.status}`);
    const { data }: any = await res.json();

    return {
      provider_account_id: data.id,
      email: null, // X OAuth 2.0 does not provide email
      name: data.name ?? data.username ?? null,
      avatar_url: data.profile_image_url ?? null,
      raw: data,
    };
  }
}
