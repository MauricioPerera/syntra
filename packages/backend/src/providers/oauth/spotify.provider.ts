import { BaseOAuthProvider, type OAuthUserProfile } from './base.provider.js';

export class SpotifyProvider extends BaseOAuthProvider {
  get providerName() { return 'spotify'; }
  get defaultAuthUrl() { return 'https://accounts.spotify.com/authorize'; }
  get defaultTokenUrl() { return 'https://accounts.spotify.com/api/token'; }
  get defaultScope() { return 'user-read-email user-read-private'; }

  async getUserProfile(accessToken: string): Promise<OAuthUserProfile> {
    const res = await fetch('https://api.spotify.com/v1/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) throw new Error(`Spotify userinfo failed: ${res.status}`);
    const data: any = await res.json();

    const avatar = data.images?.length > 0
      ? data.images[data.images.length - 1].url
      : null;

    return {
      provider_account_id: data.id,
      email: data.email ?? null,
      name: data.display_name ?? null,
      avatar_url: avatar,
      raw: data,
    };
  }
}
