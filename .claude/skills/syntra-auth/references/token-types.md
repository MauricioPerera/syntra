# Token Types and Auth Flows

## Token types

| Token | Lifetime | Purpose |
|---|---|---|
| **Access token** | Short (configurable via `session_timeout`) | Authenticate API requests. Sent as `Authorization: Bearer <token>` |
| **Refresh token** | Long-lived | Obtain new access tokens without re-login |
| **OTP code** | 6-digit, short-lived | Email verification, password reset (entered by user) |
| **OTP token** | Long string, short-lived | Magic links in emails (embedded in URL) |
| **API key** | `ik_...` prefix, long-lived | MCP and server-to-server auth. Sent as `X-API-Key` header |
| **CSRF token** | Per-session | Protect against cross-site request forgery |

## Auth flows

### Email + password

1. `auth_register` — creates user, returns tokens
2. (Optional) `auth_generate_otp_code` → send via email → `auth_verify_otp`
3. `auth_login` — returns `{ access_token, refresh_token, user }`

### OAuth

1. `auth_upsert_oauth_config` — configure provider
2. User visits `{SYNTRA_URL}/api/auth/{provider}` — redirects to provider
3. Provider redirects to callback URL with authorization code
4. Syntra exchanges code for tokens, creates/links user
5. Returns access + refresh tokens

### Admin

1. `auth_admin_login` with `ADMIN_EMAIL` and `ADMIN_PASSWORD`
2. Returns admin-level access token
3. Use for managing users, configs, and system operations

### Password reset

1. `auth_generate_otp_code` with `purpose: "password_reset"`
2. Send code to user via email
3. `auth_verify_otp` to validate
4. Update password via user profile

## API key (MCP access)

API keys (`ik_...`) are used for MCP tool access. They authenticate the agent/client, not an individual user. Managed via the secrets module or admin dashboard.
