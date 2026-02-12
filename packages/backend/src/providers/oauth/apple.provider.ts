import { BaseOAuthProvider, type OAuthUserProfile } from './base.provider.js';

export class AppleProvider extends BaseOAuthProvider {
  get providerName() { return 'apple'; }
  get defaultAuthUrl() { return 'https://appleid.apple.com/auth/authorize'; }
  get defaultTokenUrl() { return 'https://appleid.apple.com/auth/token'; }
  get defaultScope() { return 'name email'; }

  protected addExtraAuthParams(url: URL): void {
    url.searchParams.set('response_mode', 'form_post');
  }

  /**
   * Apple returns user info in the id_token JWT, not via a userinfo endpoint.
   */
  async getUserProfile(_accessToken: string, idToken?: string): Promise<OAuthUserProfile> {
    if (!idToken) {
      throw new Error('Apple requires id_token for user profile');
    }

    // Decode the JWT payload without verification (already verified during token exchange)
    const parts = idToken.split('.');
    if (parts.length !== 3) throw new Error('Invalid Apple id_token format');

    const payload = JSON.parse(
      Buffer.from(parts[1], 'base64url').toString('utf8'),
    );

    return {
      provider_account_id: payload.sub,
      email: payload.email ?? null,
      name: null, // Apple only sends name on first auth, client must pass it
      avatar_url: null,
      raw: payload,
    };
  }
}
