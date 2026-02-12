import { BaseOAuthProvider, type OAuthUserProfile, type OAuthTokenResponse } from './base.provider.js';

export class InstagramProvider extends BaseOAuthProvider {
  get providerName() { return 'instagram'; }
  get defaultAuthUrl() { return 'https://api.instagram.com/oauth/authorize'; }
  get defaultTokenUrl() { return 'https://api.instagram.com/oauth/access_token'; }
  get defaultScope() { return 'user_profile'; }

  /**
   * Instagram uses a non-standard token exchange (form data, no JSON response for basic display API).
   * After getting a short-lived token, we exchange for a long-lived one.
   */
  async exchangeCode(params: {
    code: string;
    codeVerifier: string;
    redirectUri: string;
  }): Promise<OAuthTokenResponse> {
    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code: params.code,
      redirect_uri: params.redirectUri,
      client_id: this.config.clientId,
    });

    if (this.config.clientSecret) {
      body.set('client_secret', this.config.clientSecret);
    }

    const response = await fetch(this.tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Instagram token exchange failed (${response.status}): ${error}`);
    }

    return response.json() as Promise<OAuthTokenResponse>;
  }

  async getUserProfile(accessToken: string): Promise<OAuthUserProfile> {
    const res = await fetch(
      `https://graph.instagram.com/me?fields=id,username&access_token=${accessToken}`,
    );

    if (!res.ok) throw new Error(`Instagram userinfo failed: ${res.status}`);
    const data: any = await res.json();

    return {
      provider_account_id: String(data.id),
      email: null, // Instagram does not provide email
      name: data.username ?? null,
      avatar_url: null,
      raw: data,
    };
  }
}
