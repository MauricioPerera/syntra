import { envSchema, type Env } from '@syntra/shared';

let _env: Env | null = null;

export function getEnv(): Env {
  if (!_env) {
    const result = envSchema.safeParse(process.env);
    if (!result.success) {
      const issues = result.error.issues
        .map((i) => `  ${i.path.join('.')}: ${i.message}`)
        .join('\n');
      console.error(`\nEnvironment validation failed:\n${issues}\n`);
      process.exit(1);
    }
    _env = result.data;
  }
  return _env;
}

// Validate immediately on import
export const env = getEnv();
