import { z } from 'zod';

export const envSchema = z.object({
  // Server
  PORT: z.coerce.number().default(7130),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),

  // Security (required)
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  ENCRYPTION_KEY: z.string().min(32).optional(),
  ADMIN_EMAIL: z.string().email('ADMIN_EMAIL must be a valid email'),
  ADMIN_PASSWORD: z.string().min(8, 'ADMIN_PASSWORD must be at least 8 characters'),

  // PostgreSQL
  POSTGRES_HOST: z.string().default('localhost'),
  POSTGRES_PORT: z.coerce.number().default(5432),
  POSTGRES_DB: z.string().default('syntra'),
  POSTGRES_USER: z.string().default('postgres'),
  POSTGRES_PASSWORD: z.string({ message: 'POSTGRES_PASSWORD is required' }),

  // CORS
  CORS_ORIGINS: z.string().default('http://localhost:7131'),

  // Storage (optional - falls back to local)
  STORAGE_PROVIDER: z.enum(['s3', 'local']).default('local'),
  S3_BUCKET: z.string().optional(),
  S3_REGION: z.string().optional(),
  S3_ACCESS_KEY: z.string().optional(),
  S3_SECRET_KEY: z.string().optional(),
  S3_ENDPOINT: z.string().optional(), // For MinIO/R2/etc
  LOCAL_STORAGE_PATH: z.string().default('./data/storage'),

  // Deno Runtime
  DENO_RUNTIME_URL: z.string().default('http://localhost:7133'),
  DENO_SUBHOSTING_TOKEN: z.string().optional(),
  DENO_SUBHOSTING_ORG_ID: z.string().optional(),

  // AI
  OPENROUTER_API_KEY: z.string().optional(),

  // Directories
  LOGS_DIR: z.string().default('./data/logs'),
  STORAGE_DIR: z.string().default('./data/storage'),

  // Cloud / Multi-tenant
  PROJECT_ID: z.string().default('local'),
  CLOUD_API_HOST: z.string().default('https://api.syntra.dev'),

  // Deployments / Vercel
  VERCEL_TOKEN: z.string().optional(),
  VERCEL_TEAM_ID: z.string().optional(),
  VERCEL_PROJECT_ID: z.string().optional(),
  VERCEL_WEBHOOK_SECRET: z.string().optional(),

  // Email
  EMAIL_FROM: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;
