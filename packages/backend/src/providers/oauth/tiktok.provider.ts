import { BaseOAuthProvider, type OAuthUserProfile, type OAuthTokenResponse } from './base.provider.js';

export class TiktokProvider extends BaseOAuthProvider {
  get providerName() { return 'tiktok'; }
  get defaultAuthUrl() { return 'https://www.tiktok.com/v2/auth/authorize/'; }
  get defaultTokenUrl() { return 'https://open.tiktokapis.com/v2/oauth/token/'; }
  get defaultScope() { return 'user.info.basic'; }

  /**
   * TikTok uses `client_key` instead of `client_id` in auth URL.
   */
  getAuthorizationUrl(params: {
    state: string;
    codeChallenge: string;
    redirectUri: string;
    scope?: string;
  }): string {
    const url = new URL(this.authUrl);
    url.searchParams.set('client_key', this.config.clientId);
    url.searchParams.set('redirect_uri', params.redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', params.scope ?? this.scope);
    url.searchParams.set('state', params.state);
    url.searchParams.set('code_challenge', params.codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');
    return url.toString();
  }

  /**
   * TikTok token exchange uses JSON body and `client_key` field.
   */
  async exchangeCode(params: {
    code: string;
    codeVerifier: string;
    redirectUri: string;
  }): Promise<OAuthTokenResponse> {
    const response = await fetch(this.tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: params.code,
        redirect_uri: params.redirectUri,
        code_verifier: params.codeVerifier,
        client_key: this.config.clientId,
        client_secret: this.config.clientSecret ?? '',
      }).toString(),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`TikTok token exchange failed (${response.status}): ${error}`);
    }

    return response.json() as Promise<OAuthTokenResponse>;
  }

  async getUserProfile(accessToken: string): Promise<OAuthUserProfile> {
    const res = await fetch(
      'https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url',
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );

    if (!res.ok) throw new Error(`TikTok userinfo failed: ${res.status}`);
    const { data }: any = await res.json();
    const user = data?.user ?? {};

    return {
      provider_account_id: user.open_id,
      email: null, // TikTok does not provide email in basic scope
      name: user.display_name ?? null,
      avatar_url: user.avatar_url ?? null,
      raw: user,
    };
  }
}
