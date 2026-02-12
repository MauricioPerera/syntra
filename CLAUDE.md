# Syntra

Self-hosted Backend-as-a-Service. Bun + Hono + PostgreSQL + Kysely.

## Commands

```bash
bun run dev              # Backend with hot reload (port 7130)
bun run test             # Vitest
bun run typecheck        # tsc --noEmit
bun run bench            # All benchmarks
bun run bench:mcp        # MCP protocol benchmarks
docker compose up postgres -d  # Start PostgreSQL
```

## Architecture

Monorepo: `packages/backend` (API server) + `packages/shared` (Zod schemas, types).

```
packages/backend/src/
├── app.ts                    # Hono app factory, route mounting
├── index.ts                  # Entry point: migrations → app → Bun.serve
├── env.ts                    # Zod-validated env (fails fast on startup)
├── db/                       # Kysely client, migrations, types
├── lib/                      # Shared utils: token, encryption, password, errors, response
├── middleware/                # auth, csrf, rate-limit, validate, error
├── modules/                  # Feature modules (service + route per module)
│   ├── auth/                 # JWT + Argon2 + OAuth PKCE (12 providers)
│   ├── database/             # PostgREST-style CRUD + raw SQL + RPC
│   ├── storage/              # Local or S3, signed URLs
│   ├── ai/                   # OpenRouter, vector search (pgvector)
│   ├── realtime/             # WebSocket channels + LISTEN/NOTIFY
│   ├── functions/            # Deno serverless runtime
│   ├── schedules/            # Cron jobs
│   └── ...                   # secrets, deployments, email, logs, usage, docs, webhooks, metadata
├── providers/                # External integrations (oauth/, storage/, ai/)
└── mcp/                      # MCP server (105 tools, server pool)
    ├── server.ts             # Pool: 10 pre-warmed, max 20
    ├── route.ts              # Stateless HTTP transport, tee() for SSE cleanup
    ├── middleware.ts          # API key auth + withUsageTracking
    └── tools/                # One file per module (auth, database, storage, etc.)
```

## Patterns

### Adding a new module

1. Create `modules/<name>/<name>.service.ts` — singleton with `getInstance()`
2. Create `modules/<name>/<name>.route.ts` — Hono router
3. Mount in `app.ts`: `api.route('/<name>', myRoute)`
4. Add migration if needed in `db/migrations/`

### Adding an MCP tool

1. Add tool in `mcp/tools/<module>.tools.ts`:
```typescript
server.tool(
  'module_action',
  'Description for the AI agent',
  { param: z.string().describe('What this param does') },
  (args) => withUsageTracking('module_action', async () => {
    const result = await MyService.getInstance().method(args.param);
    return toolResult(result);
  }),
);
```
2. Export `registerXTools` and add to `mcp/tools/index.ts`

### Adding a migration

Create `db/migrations/NNNN_description.ts` with `up(db)` and `down(db)` using Kysely's schema builder. Migrations auto-run on startup.

## Rules

- **Database**: Kysely only. No raw `pg` queries, no additional ORMs.
- **Validation**: Zod schemas in `packages/shared/src/schemas/`. Validate at route level via `validateBody`/`validateQuery` middleware.
- **Errors**: Throw `AppError(message, statusCode, code, nextActions)`. Error handler returns structured JSON.
- **Auth**: JWT via jose. Passwords via Argon2id. API keys via AES-256-GCM.
- **Response format**: All endpoints return `{ success, statusCode, data }` via `successResponse()`.
- **Services**: Singleton pattern (`private static instance`). Access via `Service.getInstance()`.
- **Imports**: Use `.js` extensions in all imports (Bun ESM resolution).
- **MCP tools**: Always wrap handler in `withUsageTracking()`. Return via `toolResult()`.
