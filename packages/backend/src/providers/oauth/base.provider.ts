/**
 * Base OAuth 2.0 provider with PKCE support.
 * Each provider implements authorization URL generation,
 * code exchange, and user profile retrieval.
 */
export interface OAuthUserProfile {
  provider_account_id: string;
  email: string | null;
  name: string | null;
  avatar_url: string | null;
  raw: Record<string, unknown>;
}

export interface OAuthTokenResponse {
  access_token: string;
  token_type: string;
  expires_in?: number;
  refresh_token?: string;
  id_token?: string;
  scope?: string;
}

export interface OAuthProviderConfig {
  clientId: string;
  clientSecret: string | null;
  scope: string | null;
  redirectUrl: string | null;
  authUrl: string | null;
  tokenUrl: string | null;
}

export abstract class BaseOAuthProvider {
  protected config: OAuthProviderConfig;

  constructor(config: OAuthProviderConfig) {
    this.config = config;
  }

  /** Default authorization endpoint for this provider. */
  abstract get defaultAuthUrl(): string;

  /** Default token endpoint for this provider. */
  abstract get defaultTokenUrl(): string;

  /** Default scopes if none configured. */
  abstract get defaultScope(): string;

  /** Provider name identifier. */
  abstract get providerName(): string;

  protected get authUrl(): string {
    return this.config.authUrl ?? this.defaultAuthUrl;
  }

  protected get tokenUrl(): string {
    return this.config.tokenUrl ?? this.defaultTokenUrl;
  }

  protected get scope(): string {
    return this.config.scope ?? this.defaultScope;
  }

  /**
   * Build the authorization URL with PKCE parameters.
   */
  getAuthorizationUrl(params: {
    state: string;
    codeChallenge: string;
    redirectUri: string;
    scope?: string;
  }): string {
    const url = new URL(this.authUrl);
    url.searchParams.set('client_id', this.config.clientId);
    url.searchParams.set('redirect_uri', params.redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', params.scope ?? this.scope);
    url.searchParams.set('state', params.state);
    url.searchParams.set('code_challenge', params.codeChallenge);
    url.searchParams.set('code_challenge_method', 'S256');

    this.addExtraAuthParams(url);
    return url.toString();
  }

  /**
   * Override to add provider-specific authorization params.
   */
  protected addExtraAuthParams(_url: URL): void {}

  /**
   * Exchange authorization code for tokens using PKCE.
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
      code_verifier: params.codeVerifier,
      client_id: this.config.clientId,
    });

    if (this.config.clientSecret) {
      body.set('client_secret', this.config.clientSecret);
    }

    const response = await fetch(this.tokenUrl, {
      method: 'POST',
      headers: this.getTokenRequestHeaders(),
      body: body.toString(),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Token exchange failed (${response.status}): ${error}`);
    }

    return response.json() as Promise<OAuthTokenResponse>;
  }

  /**
   * Override to customize token request headers.
   */
  protected getTokenRequestHeaders(): Record<string, string> {
    return { 'Content-Type': 'application/x-www-form-urlencoded' };
  }

  /**
   * Fetch user profile from the provider using the access token.
   */
  abstract getUserProfile(accessToken: string, idToken?: string): Promise<OAuthUserProfile>;
}
