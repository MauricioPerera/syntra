# OAuth Provider Configuration

## Provider setup

Each provider needs a `client_id` and `client_secret` from its developer console. Use `auth_upsert_oauth_config` to configure.

## Providers

### Google

| Field | Value |
|---|---|
| `provider` | `google` |
| `scope` | `openid email profile` |
| `redirect_url` | `{SYNTRA_URL}/api/auth/callback/google` |
| Console | https://console.cloud.google.com/apis/credentials |

### GitHub

| Field | Value |
|---|---|
| `provider` | `github` |
| `scope` | `user:email read:user` |
| `redirect_url` | `{SYNTRA_URL}/api/auth/callback/github` |
| Console | https://github.com/settings/developers |

### Discord

| Field | Value |
|---|---|
| `provider` | `discord` |
| `scope` | `identify email` |
| `redirect_url` | `{SYNTRA_URL}/api/auth/callback/discord` |
| Console | https://discord.com/developers/applications |

### Microsoft

| Field | Value |
|---|---|
| `provider` | `microsoft` |
| `scope` | `openid email profile User.Read` |
| `redirect_url` | `{SYNTRA_URL}/api/auth/callback/microsoft` |
| Console | https://portal.azure.com/#blade/Microsoft_AAD_RegisteredApps |

### Twitter/X

| Field | Value |
|---|---|
| `provider` | `twitter` |
| `scope` | `tweet.read users.read` |
| `redirect_url` | `{SYNTRA_URL}/api/auth/callback/twitter` |
| Console | https://developer.twitter.com/en/portal/dashboard |

## Redirect URL pattern

All redirect URLs follow: `{SYNTRA_URL}/api/auth/callback/{provider}`

Replace `{SYNTRA_URL}` with your Syntra server URL (e.g. `http://localhost:7130` or `https://api.yourapp.com`).

## Example: add Google OAuth

```json
{
  "provider": "google",
  "client_id": "123456789.apps.googleusercontent.com",
  "client_secret": "GOCSPX-xxxxxxxxxxxx",
  "scope": "openid email profile",
  "redirect_url": "http://localhost:7130/api/auth/callback/google",
  "enabled": true
}
```
