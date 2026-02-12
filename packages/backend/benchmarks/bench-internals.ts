/**
 * Internal / Infrastructure Benchmarks
 *
 * Tests low-level operations: JWT sign/verify, encryption, hashing, DB pool.
 * These run in-process (no HTTP), measuring raw function performance.
 *
 * Usage: bun benchmarks/bench-internals.ts
 */

// Setup env before any imports
process.env.NODE_ENV = process.env.NODE_ENV ?? 'development';
process.env.JWT_SECRET = process.env.JWT_SECRET ?? 'benchmark-jwt-secret-at-least-32-characters-long';
process.env.ENCRYPTION_KEY = process.env.ENCRYPTION_KEY ?? 'benchmark-encryption-key-32-chars-min';
process.env.ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'admin@bench.local';
process.env.ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? 'BenchAdmin1234';
process.env.POSTGRES_PASSWORD = process.env.POSTGRES_PASSWORD ?? 'postgres';

import { computeStats, printTable, type BenchResult } from './config.js';

const ITERATIONS = 1000;
const results: BenchResult[] = [];

// ── JWT Benchmarks ──

async function benchJwt() {
  const { signAccessToken, verifyAccessToken, signRefreshToken, verifyRefreshToken } =
    await import('../src/lib/token.js');

  const payload = { sub: '00000000-0000-0000-0000-000000000001', email: 'bench@test.local', role: 'project_admin' };

  // Sign access token
  {
    const latencies: number[] = [];
    for (let i = 0; i < ITERATIONS; i++) {
      const start = performance.now();
      await signAccessToken(payload);
      latencies.push(performance.now() - start);
    }
    results.push(computeStats('JWT signAccessToken', latencies, 0));
  }

  // Verify access token
  {
    const token = await signAccessToken(payload);
    const latencies: number[] = [];
    for (let i = 0; i < ITERATIONS; i++) {
      const start = performance.now();
      await verifyAccessToken(token);
      latencies.push(performance.now() - start);
    }
    results.push(computeStats('JWT verifyAccessToken', latencies, 0));
  }

  // Sign + Verify round-trip
  {
    const latencies: number[] = [];
    for (let i = 0; i < ITERATIONS; i++) {
      const start = performance.now();
      const t = await signAccessToken(payload);
      await verifyAccessToken(t);
      latencies.push(performance.now() - start);
    }
    results.push(computeStats('JWT sign+verify round-trip', latencies, 0));
  }

  // Refresh token sign
  {
    const latencies: number[] = [];
    for (let i = 0; i < ITERATIONS; i++) {
      const start = performance.now();
      await signRefreshToken(payload.sub);
      latencies.push(performance.now() - start);
    }
    results.push(computeStats('JWT signRefreshToken', latencies, 0));
  }
}

// ── Encryption Benchmarks ──

async function benchEncryption() {
  const { encrypt, decrypt } = await import('../src/lib/encryption.js');

  const smallPayload = JSON.stringify({ user_id: '123', role: 'admin' });
  const mediumPayload = JSON.stringify({ data: 'x'.repeat(1000) });
  const largePayload = JSON.stringify({ data: 'x'.repeat(10000) });

  // Encrypt small
  {
    const latencies: number[] = [];
    for (let i = 0; i < ITERATIONS; i++) {
      const start = performance.now();
      encrypt(smallPayload);
      latencies.push(performance.now() - start);
    }
    results.push(computeStats('AES-256-GCM encrypt (40B)', latencies, 0));
  }

  // Decrypt small
  {
    const encrypted = encrypt(smallPayload);
    const latencies: number[] = [];
    for (let i = 0; i < ITERATIONS; i++) {
      const start = performance.now();
      decrypt(encrypted);
      latencies.push(performance.now() - start);
    }
    results.push(computeStats('AES-256-GCM decrypt (40B)', latencies, 0));
  }

  // Encrypt medium (1KB)
  {
    const latencies: number[] = [];
    for (let i = 0; i < ITERATIONS; i++) {
      const start = performance.now();
      encrypt(mediumPayload);
      latencies.push(performance.now() - start);
    }
    results.push(computeStats('AES-256-GCM encrypt (1KB)', latencies, 0));
  }

  // Encrypt large (10KB)
  {
    const latencies: number[] = [];
    for (let i = 0; i < ITERATIONS; i++) {
      const start = performance.now();
      encrypt(largePayload);
      latencies.push(performance.now() - start);
    }
    results.push(computeStats('AES-256-GCM encrypt (10KB)', latencies, 0));
  }

  // Encrypt+Decrypt round-trip
  {
    const latencies: number[] = [];
    for (let i = 0; i < ITERATIONS; i++) {
      const start = performance.now();
      const enc = encrypt(smallPayload);
      decrypt(enc);
      latencies.push(performance.now() - start);
    }
    results.push(computeStats('AES-256-GCM round-trip (40B)', latencies, 0));
  }
}

// ── Argon2 Benchmarks ──

async function benchArgon2() {
  const argon2 = await import('@node-rs/argon2');
  const password = 'BenchmarkPassword123!';

  // Hash
  {
    const latencies: number[] = [];
    const iters = 20; // argon2 is intentionally slow
    for (let i = 0; i < iters; i++) {
      const start = performance.now();
      await argon2.hash(password);
      latencies.push(performance.now() - start);
    }
    results.push(computeStats('Argon2 hash', latencies, 0));
  }

  // Verify
  {
    const hash = await argon2.hash(password);
    const latencies: number[] = [];
    const iters = 20;
    for (let i = 0; i < iters; i++) {
      const start = performance.now();
      await argon2.verify(hash, password);
      latencies.push(performance.now() - start);
    }
    results.push(computeStats('Argon2 verify', latencies, 0));
  }
}

// ── CSRF Token Benchmarks ──

async function benchCsrf() {
  const { generateCsrfToken, verifyCsrfToken } = await import('../src/lib/token.js');
  const fakeRefreshToken = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc123';

  // Generate
  {
    const latencies: number[] = [];
    for (let i = 0; i < ITERATIONS; i++) {
      const start = performance.now();
      generateCsrfToken(fakeRefreshToken);
      latencies.push(performance.now() - start);
    }
    results.push(computeStats('CSRF generateToken (HMAC)', latencies, 0));
  }

  // Verify
  {
    const token = generateCsrfToken(fakeRefreshToken);
    const latencies: number[] = [];
    for (let i = 0; i < ITERATIONS; i++) {
      const start = performance.now();
      verifyCsrfToken(token, fakeRefreshToken);
      latencies.push(performance.now() - start);
    }
    results.push(computeStats('CSRF verifyToken (timing-safe)', latencies, 0));
  }
}

// ── Zod Validation Benchmarks ──

async function benchZod() {
  const { z } = await import('zod');
  const { envSchema } = await import('@syntra/shared');

  // Simple schema parse
  {
    const schema = z.object({
      name: z.string().min(1).max(255),
      email: z.string().email(),
      age: z.number().min(0).max(150),
    });

    const valid = { name: 'John', email: 'john@test.com', age: 30 };
    const latencies: number[] = [];
    for (let i = 0; i < ITERATIONS; i++) {
      const start = performance.now();
      schema.parse(valid);
      latencies.push(performance.now() - start);
    }
    results.push(computeStats('Zod parse (simple object)', latencies, 0));
  }

  // Complex schema (env schema)
  {
    const mockEnv = {
      PORT: '7130',
      NODE_ENV: 'development',
      JWT_SECRET: 'a'.repeat(32),
      ADMIN_EMAIL: 'admin@test.com',
      ADMIN_PASSWORD: 'password123',
      POSTGRES_PASSWORD: 'postgres',
    };

    const latencies: number[] = [];
    for (let i = 0; i < ITERATIONS; i++) {
      const start = performance.now();
      envSchema.safeParse(mockEnv);
      latencies.push(performance.now() - start);
    }
    results.push(computeStats('Zod safeParse (env schema 30+)', latencies, 0));
  }

  // Array of records validation
  {
    const schema = z.object({
      records: z.array(z.record(z.string(), z.unknown())).min(1),
    });

    const data = {
      records: Array.from({ length: 100 }, (_, i) => ({
        id: i,
        name: `record-${i}`,
        value: Math.random(),
        active: i % 2 === 0,
      })),
    };

    const latencies: number[] = [];
    for (let i = 0; i < ITERATIONS; i++) {
      const start = performance.now();
      schema.parse(data);
      latencies.push(performance.now() - start);
    }
    results.push(computeStats('Zod parse (100 records array)', latencies, 0));
  }
}

// ── JSON Serialization ──

async function benchJson() {
  const small = { id: '123', name: 'test', role: 'admin' };
  const medium = { users: Array.from({ length: 100 }, (_, i) => ({ id: i, name: `user-${i}`, email: `user${i}@test.com` })) };
  const large = { rows: Array.from({ length: 1000 }, (_, i) => ({ id: i, data: 'x'.repeat(100), ts: Date.now() })) };

  // Stringify small
  {
    const latencies: number[] = [];
    for (let i = 0; i < ITERATIONS; i++) {
      const start = performance.now();
      JSON.stringify(small);
      latencies.push(performance.now() - start);
    }
    results.push(computeStats('JSON.stringify (small)', latencies, 0));
  }

  // Stringify medium (100 items)
  {
    const latencies: number[] = [];
    for (let i = 0; i < ITERATIONS; i++) {
      const start = performance.now();
      JSON.stringify(medium);
      latencies.push(performance.now() - start);
    }
    results.push(computeStats('JSON.stringify (100 items)', latencies, 0));
  }

  // Stringify + parse large (1000 items)
  {
    const str = JSON.stringify(large);
    const latencies: number[] = [];
    for (let i = 0; i < ITERATIONS; i++) {
      const start = performance.now();
      JSON.parse(str);
      latencies.push(performance.now() - start);
    }
    results.push(computeStats('JSON.parse (1000 items ~130KB)', latencies, 0));
  }
}

// ── MCP Server Creation ──

async function benchMcpServerCreation() {
  const { createMcpServer } = await import('../src/mcp/server.js');

  const latencies: number[] = [];
  for (let i = 0; i < 200; i++) {
    const start = performance.now();
    createMcpServer();
    latencies.push(performance.now() - start);
  }
  results.push(computeStats('McpServer creation (105 tools)', latencies, 0));
}

// ── Run ──

async function main() {
  console.log('\nSyntra Internal Benchmarks');
  console.log(`Iterations: ${ITERATIONS} (argon2: 20)\n`);

  console.log('--- Crypto ---');
  await benchJwt();
  await benchEncryption();
  await benchArgon2();
  await benchCsrf();

  console.log('\n--- Validation ---');
  await benchZod();

  console.log('\n--- Serialization ---');
  await benchJson();

  console.log('\n--- MCP ---');
  await benchMcpServerCreation();

  // Summary
  printTable(results);

  console.log(`\nDone. ${results.reduce((s, r) => s + r.iterations, 0)} total operations.`);
}

main().catch(console.error);
