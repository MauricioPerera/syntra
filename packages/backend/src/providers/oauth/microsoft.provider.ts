import { BaseOAuthProvider, type OAuthUserProfile } from './base.provider.js';

export class MicrosoftProvider extends BaseOAuthProvider {
  get providerName() { return 'microsoft'; }
  get defaultAuthUrl() { return 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize'; }
  get defaultTokenUrl() { return 'https://login.microsoftonline.com/common/oauth2/v2.0/token'; }
  get defaultScope() { return 'openid email profile User.Read'; }

  async getUserProfile(accessToken: string): Promise<OAuthUserProfile> {
    const res = await fetch('https://graph.microsoft.com/v1.0/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) throw new Error(`Microsoft userinfo failed: ${res.status}`);
    const data: any = await res.json();

    return {
      provider_account_id: data.id,
      email: data.mail ?? data.userPrincipalName ?? null,
      name: data.displayName ?? null,
      avatar_url: null, // Microsoft Graph photo requires separate request
      raw: data,
    };
  }
}
