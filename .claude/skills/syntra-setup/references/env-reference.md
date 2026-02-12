# Syntra Environment Variables

## Required

| Variable | Validation | Description |
|---|---|---|
| `JWT_SECRET` | min 32 chars | Token signing key. Generate: `openssl rand -base64 32` |
| `ADMIN_EMAIL` | valid email | Initial admin account |
| `ADMIN_PASSWORD` | min 8 chars | Initial admin password |
| `POSTGRES_PASSWORD` | non-empty | Database password |

## Server

| Variable | Default | Description |
|---|---|---|
| `PORT` | `7130` | API server port |
| `NODE_ENV` | `development` | `development`, `production`, or `test` |
| `CORS_ORIGINS` | `http://localhost:7131` | Comma-separated allowed origins |

## Database

| Variable | Default |
|---|---|
| `POSTGRES_HOST` | `localhost` |
| `POSTGRES_PORT` | `5432` |
| `POSTGRES_DB` | `syntra` |
| `POSTGRES_USER` | `postgres` |

## Storage

| Variable | Default | Description |
|---|---|---|
| `STORAGE_PROVIDER` | `local` | `local` or `s3` |
| `LOCAL_STORAGE_PATH` | `./data/storage` | Path for local files |
| `S3_BUCKET` | — | S3-compatible bucket |
| `S3_REGION` | — | S3 region |
| `S3_ACCESS_KEY` | — | S3 access key |
| `S3_SECRET_KEY` | — | S3 secret key |
| `S3_ENDPOINT` | — | Custom endpoint (MinIO, R2) |

## Integrations

| Variable | Description |
|---|---|
| `ENCRYPTION_KEY` | AES-256-GCM key for secrets (min 32 chars) |
| `OPENROUTER_API_KEY` | AI features (chat, embeddings, images) |
| `DENO_RUNTIME_URL` | Functions runtime (default: `http://localhost:7133`) |
| `EMAIL_FROM` | Sender address |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | Email delivery |
| `VERCEL_TOKEN` / `VERCEL_TEAM_ID` / `VERCEL_PROJECT_ID` | Deployments |

All variables validated with Zod on startup. Server refuses to start with clear errors if required values are missing.
