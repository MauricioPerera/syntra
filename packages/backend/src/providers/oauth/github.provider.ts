import { BaseOAuthProvider, type OAuthUserProfile } from './base.provider.js';

export class GithubProvider extends BaseOAuthProvider {
  get providerName() { return 'github'; }
  get defaultAuthUrl() { return 'https://github.com/login/oauth/authorize'; }
  get defaultTokenUrl() { return 'https://github.com/login/oauth/access_token'; }
  get defaultScope() { return 'user:email read:user'; }

  protected getTokenRequestHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    };
  }

  async getUserProfile(accessToken: string): Promise<OAuthUserProfile> {
    const [userRes, emailsRes] = await Promise.all([
      fetch('https://api.github.com/user', {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/vnd.github+json' },
      }),
      fetch('https://api.github.com/user/emails', {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/vnd.github+json' },
      }),
    ]);

    if (!userRes.ok) throw new Error(`GitHub user failed: ${userRes.status}`);
    const user: any = await userRes.json();

    let email: string | null = user.email;
    if (!email && emailsRes.ok) {
      const emails = (await emailsRes.json()) as any[];
      const primary = emails.find((e) => e.primary && e.verified);
      email = primary?.email ?? emails[0]?.email ?? null;
    }

    return {
      provider_account_id: String(user.id),
      email,
      name: user.name ?? user.login ?? null,
      avatar_url: user.avatar_url ?? null,
      raw: user,
    };
  }
}
