# Syntra

Self-hosted Backend-as-a-Service platform. Authentication, database, storage, realtime, serverless functions, AI, scheduled jobs and more — through a single unified API.

## Stack

| Layer | Technology |
|---|---|
| Runtime | Bun |
| HTTP Framework | Hono |
| Database | PostgreSQL 15 + Kysely |
| Realtime | Bun WebSockets + PostgreSQL LISTEN/NOTIFY |
| Functions | Deno (isolated container) |
| Validation | Zod |
| Auth | JWT (Jose) + Argon2 |
| AI | OpenRouter |
| Storage | Local filesystem or AWS S3 + CloudFront |
| Testing | Vitest |
| Linting | Biome |

## Project Structure

```
syntra/
├── packages/
│   ├── backend/            # Main API server (Bun + Hono)
│   └── shared/             # Shared types, Zod schemas, constants
├── functions/              # Deno serverless functions runtime
├── deploy/
│   └── docker-init/db/     # PostgreSQL init scripts
├── docker-compose.yml      # postgres + syntra + deno
└── .env.example
```

## Quick Start

### Prerequisites

- [Bun](https://bun.sh/) >= 1.0
- [Docker](https://www.docker.com/) and Docker Compose
- PostgreSQL 15 (or use Docker)

### Setup

```bash
# Clone and install
git clone <repo-url> && cd syntra
bun install

# Configure environment
cp .env.example .env
# Edit .env — fill in JWT_SECRET, ENCRYPTION_KEY, ADMIN_EMAIL, ADMIN_PASSWORD
```

Generate required secrets:

```bash
openssl rand -base64 32  # use for JWT_SECRET
openssl rand -base64 32  # use for ENCRYPTION_KEY
```

### Run with Docker

```bash
docker compose up
```

This starts three services:

| Service | Port | Description |
|---|---|---|
| postgres | 5432 | PostgreSQL 15 Alpine |
| syntra | 7130 | Main API (Bun) |
| deno | 7133 | Functions runtime (Deno) |

### Run Locally (development)

```bash
# Start PostgreSQL (via Docker or local install)
docker compose up postgres -d

# Start the backend with hot reload
bun run dev
```

## Environment Variables

### Required

| Variable | Description |
|---|---|
| `JWT_SECRET` | Token signing key (min 32 chars) |
| `ENCRYPTION_KEY` | Secret encryption key (min 32 chars) |
| `ADMIN_EMAIL` | Initial admin user email |
| `ADMIN_PASSWORD` | Initial admin password (min 8 chars) |
| `POSTGRES_PASSWORD` | Database password |

### Optional

| Variable | Description |
|---|---|
| `PORT` | Server port (default: `7130`) |
| `NODE_ENV` | `development` or `production` |
| `CORS_ORIGINS` | Comma-separated allowed origins |
| `AWS_S3_BUCKET` | S3 bucket for cloud storage |
| `AWS_REGION` | AWS region |
| `AWS_ACCESS_KEY_ID` | AWS credentials |
| `AWS_SECRET_ACCESS_KEY` | AWS credentials |
| `AWS_CLOUDFRONT_URL` | CloudFront distribution URL |
| `DENO_RUNTIME_URL` | Deno runtime URL (default: `http://localhost:7133`) |
| `OPENROUTER_API_KEY` | API key for AI features |
| `VERCEL_TOKEN` | Vercel deployment integration |
| `EMAIL_FROM` | Sender address for transactional emails |
| `SMTP_HOST` | SMTP server host |
| `SMTP_PORT` | SMTP port (default: `587`) |
| `SMTP_USER` | SMTP credentials |
| `SMTP_PASS` | SMTP credentials |
| `LOGS_DIR` | Log files directory (default: `./data/logs`) |
| `STORAGE_DIR` | Local storage directory (default: `./data/storage`) |

## API Reference

Base URL: `http://localhost:7130/api`

### Auth `/api/auth`

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/users` | — | Register user |
| POST | `/sessions` | — | Login |
| POST | `/admin/sessions` | — | Admin login |
| POST | `/refresh` | Refresh token | Refresh access token |
| POST | `/logout` | User | Logout |
| GET | `/sessions/current` | User | Get current session |
| POST | `/tokens/anon` | Admin | Generate anonymous token |
| PATCH | `/profiles/current` | User | Update own profile |
| GET | `/profiles/:userId` | User | Get public profile |
| GET | `/users` | Admin | List all users |
| GET | `/users/:userId` | Admin | Get user by ID |
| DELETE | `/users` | Admin | Delete users |
| GET | `/config` | Admin | Get auth config |
| PUT | `/config` | Admin | Update auth config |
| GET | `/public-config` | — | Public auth settings |

#### Email Verification & Password Reset

| Method | Endpoint | Description |
|---|---|---|
| POST | `/email/send-verification` | Send verification email |
| POST | `/email/verify` | Verify email with OTP |
| POST | `/email/send-reset-password` | Send password reset email |
| POST | `/email/reset-password` | Reset password with token |

#### OAuth (PKCE)

| Method | Endpoint | Description |
|---|---|---|
| GET | `/oauth/providers` | List enabled OAuth providers |
| GET | `/oauth/:provider` | Start OAuth flow |
| GET | `/oauth/:provider/callback` | OAuth callback |
| POST | `/oauth/exchange` | Exchange code for tokens |
| GET | `/oauth/configs` | List OAuth configs (admin) |
| POST | `/oauth/configs` | Create/update OAuth config (admin) |
| DELETE | `/oauth/configs/:provider` | Delete OAuth config (admin) |

Supported providers: Google, GitHub, Discord, Microsoft, LinkedIn, Apple, X (Twitter), Facebook, Instagram, TikTok, Spotify.

### Database `/api/database`

#### Tables

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/tables` | Admin | List all tables |
| POST | `/tables` | Admin | Create table |
| GET | `/tables/:name/schema` | Admin | Get table schema |
| PATCH | `/tables/:name/schema` | Admin | Alter table |
| DELETE | `/tables/:name` | Admin | Drop table |

#### Records (PostgREST-style)

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/records/:table` | User | Query records |
| POST | `/records/:table` | User | Insert records |
| PATCH | `/records/:table` | User | Update records |
| DELETE | `/records/:table` | User | Delete records |

**Query parameters:**

```
?select=id,name,email               # Column selection
?status=eq.active                    # Equality
?age=gt.18                           # Greater than (also: gte, lt, lte)
?name=like.%John%                    # Pattern matching
?role=in.(admin,editor)              # In list
?order=created_at.desc              # Sorting
?limit=10&offset=20                 # Pagination
```

#### RPC & Metadata

| Method | Endpoint | Description |
|---|---|---|
| POST | `/rpc/:functionName` | Execute PostgreSQL function |
| GET | `/functions` | List database functions |
| GET | `/indexes` | List indexes |
| GET | `/policies` | List RLS policies |
| GET | `/triggers` | List triggers |

### Storage `/api/storage`

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/buckets` | Admin | List buckets |
| POST | `/buckets` | Admin | Create bucket |
| GET | `/buckets/:id` | Admin | Get bucket |
| PATCH | `/buckets/:id` | Admin | Update bucket |
| DELETE | `/buckets/:id` | Admin | Delete bucket |
| GET | `/objects/:bucket` | User | List objects |
| POST | `/objects/:bucket/:key` | User | Upload object |
| GET | `/objects/:bucket/:key` | User | Download object |
| DELETE | `/objects/:bucket/:key` | User | Delete object |
| POST | `/signed/upload` | User | Get signed upload URL |
| POST | `/signed/download` | User | Get signed download URL |
| POST | `/copy` | User | Copy object |

### Realtime `/api/realtime`

#### HTTP

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/channels` | Admin | List channels |
| POST | `/channels` | Admin | Create channel |
| GET | `/channels/:id` | Admin | Get channel |
| PATCH | `/channels/:id` | Admin | Update channel |
| DELETE | `/channels/:id` | Admin | Delete channel |
| GET | `/channels/:id/messages` | Admin | Message history |
| GET | `/channels/:id/stats` | Admin | Channel stats |
| POST | `/publish` | User | Publish message |
| GET | `/stats` | Admin | Live connection stats |

#### WebSocket

Connect to `ws://localhost:7130/api/realtime?token={jwt}`

```json
// Subscribe
{ "type": "subscribe", "channel": "room:123" }

// Publish
{ "type": "publish", "channel": "room:123", "event": "message", "payload": { "text": "hello" } }

// Unsubscribe
{ "type": "unsubscribe", "channel": "room:123" }

// Heartbeat
{ "type": "ping" }  →  { "type": "pong" }
```

### AI `/api/ai`

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| POST | `/chat` | User | Chat completion (supports streaming) |
| POST | `/images` | User | Generate images |
| POST | `/embeddings` | User | Generate embeddings |
| GET | `/configs` | Admin | List AI configs |
| POST | `/configs` | Admin | Create AI config |
| GET | `/configs/:id` | Admin | Get config |
| PATCH | `/configs/:id` | Admin | Update config |
| DELETE | `/configs/:id` | Admin | Delete config |
| GET | `/usage` | Admin | Usage stats |
| GET | `/usage/list` | Admin | Usage records |

### Functions `/api/functions`

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/` | Admin | List functions |
| POST | `/` | Admin | Create function |
| GET | `/:id` | Admin | Get function |
| PATCH | `/:id` | Admin | Update function |
| DELETE | `/:id` | Admin | Delete function |
| POST | `/:id/deploy` | Admin | Deploy to Deno runtime |
| GET | `/:id/deployments` | Admin | List deployments |
| POST | `/:slug/invoke` | User | Invoke function by slug |

### Schedules `/api/schedules`

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/` | Admin | List scheduled jobs |
| POST | `/` | Admin | Create job |
| GET | `/:id` | Admin | Get job |
| PATCH | `/:id` | Admin | Update job |
| DELETE | `/:id` | Admin | Delete job |
| POST | `/:id/toggle` | Admin | Toggle active/inactive |
| GET | `/:id/logs` | Admin | Execution logs |

### MCP (Model Context Protocol) `/api/mcp`

Syntra exposes all its capabilities as an MCP server, allowing AI agents (Claude Code, Cursor, etc.) to manage your entire backend through natural language.

**Transport:** Streamable HTTP (stateless, JSON-RPC over POST)

**Configuration:**

```json
{
  "mcpServers": {
    "syntra": {
      "type": "streamable-http",
      "url": "http://localhost:7130/api/mcp",
      "headers": { "X-API-Key": "ik_your_api_key" }
    }
  }
}
```

**105 tools** across 10 modules:

| Module | Tools | Examples |
|---|---|---|
| auth | 18 | `auth_register`, `auth_login`, `auth_list_users`, `auth_get_config` |
| database | 17 | `database_create_table`, `database_select_records`, `database_execute_sql` |
| storage | 12 | `storage_create_bucket`, `storage_upload_object`, `storage_get_signed_url` |
| ai | 16 | `ai_chat_completion`, `ai_generate_embedding`, `ai_vector_search` |
| realtime | 8 | `realtime_create_channel`, `realtime_publish_message` |
| functions | 9 | `functions_create`, `functions_deploy`, `functions_invoke` |
| schedules | 7 | `schedules_create_job`, `schedules_toggle_active` |
| secrets | 4 | `secrets_create`, `secrets_list`, `secrets_rotate_api_key` |
| system | 11 | `system_get_metadata`, `system_list_modules`, `system_send_email` |
| usage | 3 | `usage_get_stats`, `usage_list_records` |

Uses a pre-warmed server pool (10 instances) for low-latency responses (~4ms overhead over direct HTTP).

### Other Endpoints

| Endpoint | Description |
|---|---|
| `/api/secrets` | Encrypted environment variables management |
| `/api/email` | Send transactional emails via SMTP |
| `/api/webhooks` | Webhook management and delivery |
| `/api/logs` | Application log retrieval |
| `/api/deployments` | Vercel deployment integration |
| `/api/metadata` | Project metadata |
| `/api/usage` | Usage metrics |
| `/api/docs` | API documentation |
| `/api/health` | Health check |

## Database Schema

Seven PostgreSQL schemas for logical separation:

```
auth          →  users, user_providers, configs, oauth_configs, email_otps
system        →  secrets, audit_logs, deployments, mcp_usage
ai            →  configs, usage
storage       →  buckets, objects
functions     →  definitions, deployments
realtime      →  channels, messages
schedules     →  jobs, job_logs
```

Key features:
- Row Level Security on `auth.users` with helper functions `auth.uid()`, `auth.role()`, `auth.email()`
- Auto-updating `updated_at` via triggers
- `pg_notify('realtime_message')` for realtime integration
- Migrations auto-run on server startup

## Authentication Flow

### JWT Token Types

| Token | Lifetime | Delivery |
|---|---|---|
| Access token | 15 minutes | Response body |
| Refresh token | 7 days | httpOnly cookie (web) or response body (mobile) |
| CSRF token | Tied to refresh | Response body |
| Anonymous token | 24 hours | Response body |
| API key | 365 days | Response body |

### OAuth PKCE Flow

1. Client generates `code_verifier` and `code_challenge`
2. `GET /api/auth/oauth/:provider` returns authorization URL
3. User authorizes with provider
4. Provider redirects with authorization code
5. `POST /api/auth/oauth/exchange` exchanges code + verifier for tokens

## Security

- **Passwords** — Argon2id (memory-hard)
- **Secrets** — AES-256-GCM encryption at rest
- **JWT** — HMAC-SHA256 signing
- **SQL Injection** — Parameterized queries via Kysely
- **Rate Limiting** — Per-endpoint limits on auth and email
- **CSRF** — Token derived from refresh token hash
- **RLS** — PostgreSQL row-level security policies
- **Table Names** — Regex whitelist validation
- **Storage** — Signed URLs for temporary access, public/private bucket separation

## Scripts

```bash
bun run dev              # Start backend with hot reload
bun run build            # Build all packages
bun run test             # Run tests (Vitest)
bun run typecheck        # TypeScript type checking
bun run lint             # Biome lint check
bun run lint:fix         # Biome lint auto-fix
bun run bench            # Run all benchmarks
bun run bench:http       # HTTP endpoint benchmarks
bun run bench:mcp        # MCP protocol benchmarks
bun run bench:internals  # In-process crypto/JWT/Zod benchmarks
bun run bench:stress     # Progressive load / stress test
```

## License

Apache-2.0
