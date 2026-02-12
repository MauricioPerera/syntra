/**
 * Benchmark configuration.
 * Expects a running Syntra server with a valid API key.
 *
 * Set env vars or edit defaults below:
 *   BENCH_URL       — base URL (default: http://localhost:7130)
 *   BENCH_API_KEY   — ik_* API key
 *   BENCH_ADMIN_EMAIL    — admin email
 *   BENCH_ADMIN_PASSWORD — admin password
 */

export const BASE_URL = process.env.BENCH_URL ?? 'http://localhost:7130';
export const API_KEY = process.env.BENCH_API_KEY ?? '';
export const ADMIN_EMAIL = process.env.BENCH_ADMIN_EMAIL ?? 'admin@insforge.local';
export const ADMIN_PASSWORD = process.env.BENCH_ADMIN_PASSWORD ?? 'AdminTest1234';

// Benchmark parameters
export const WARMUP_ROUNDS = 5;
export const ITERATIONS = 100;
export const CONCURRENT_LEVELS = [1, 5, 10, 25, 50];

export interface BenchResult {
  name: string;
  iterations: number;
  total_ms: number;
  avg_ms: number;
  min_ms: number;
  max_ms: number;
  p50_ms: number;
  p95_ms: number;
  p99_ms: number;
  rps: number;
  errors: number;
}

export function percentile(sorted: number[], p: number): number {
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, idx)];
}

export function computeStats(name: string, latencies: number[], errors: number): BenchResult {
  const sorted = [...latencies].sort((a, b) => a - b);
  const total = sorted.reduce((a, b) => a + b, 0);
  return {
    name,
    iterations: sorted.length,
    total_ms: Math.round(total * 100) / 100,
    avg_ms: Math.round((total / sorted.length) * 100) / 100,
    min_ms: Math.round(sorted[0] * 100) / 100,
    max_ms: Math.round(sorted[sorted.length - 1] * 100) / 100,
    p50_ms: Math.round(percentile(sorted, 50) * 100) / 100,
    p95_ms: Math.round(percentile(sorted, 95) * 100) / 100,
    p99_ms: Math.round(percentile(sorted, 99) * 100) / 100,
    rps: Math.round((sorted.length / (total / 1000)) * 100) / 100,
    errors,
  };
}

export function printResult(r: BenchResult) {
  console.log(`  ${r.name}`);
  console.log(`    ${r.iterations} iterations | ${r.errors} errors`);
  console.log(`    avg ${r.avg_ms}ms | p50 ${r.p50_ms}ms | p95 ${r.p95_ms}ms | p99 ${r.p99_ms}ms`);
  console.log(`    min ${r.min_ms}ms | max ${r.max_ms}ms | ~${r.rps} req/s`);
}

export function printTable(results: BenchResult[]) {
  console.log('\n┌─────────────────────────────────────┬───────┬────────┬────────┬────────┬────────┬──────────┐');
  console.log('│ Benchmark                           │  Avg  │  p50   │  p95   │  p99   │  Max   │   req/s  │');
  console.log('├─────────────────────────────────────┼───────┼────────┼────────┼────────┼────────┼──────────┤');
  for (const r of results) {
    const name = r.name.padEnd(37);
    const avg = `${r.avg_ms}`.padStart(5);
    const p50 = `${r.p50_ms}`.padStart(6);
    const p95 = `${r.p95_ms}`.padStart(6);
    const p99 = `${r.p99_ms}`.padStart(6);
    const max = `${r.max_ms}`.padStart(6);
    const rps = `${r.rps}`.padStart(8);
    console.log(`│ ${name}│${avg} │${p50} │${p95} │${p99} │${max} │${rps} │`);
  }
  console.log('└─────────────────────────────────────┴───────┴────────┴────────┴────────┴────────┴──────────┘');
}

/** Run a single async function N times sequentially, collecting latencies. */
export async function benchSequential(
  fn: () => Promise<void>,
  iterations: number,
  warmup: number = WARMUP_ROUNDS,
): Promise<{ latencies: number[]; errors: number }> {
  // Warmup
  for (let i = 0; i < warmup; i++) {
    try { await fn(); } catch {}
  }

  const latencies: number[] = [];
  let errors = 0;

  for (let i = 0; i < iterations; i++) {
    const start = performance.now();
    try {
      await fn();
    } catch {
      errors++;
    }
    latencies.push(performance.now() - start);
  }

  return { latencies, errors };
}

/** Run N total calls with C concurrency. */
export async function benchConcurrent(
  fn: () => Promise<void>,
  total: number,
  concurrency: number,
): Promise<{ latencies: number[]; errors: number }> {
  const latencies: number[] = [];
  let errors = 0;
  let pending = total;

  async function worker() {
    while (pending > 0) {
      pending--;
      const start = performance.now();
      try {
        await fn();
      } catch {
        errors++;
      }
      latencies.push(performance.now() - start);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, total) }, () => worker());
  await Promise.all(workers);

  return { latencies, errors };
}

/** HTTP helper */
export async function http(
  method: string,
  path: string,
  opts: { body?: unknown; token?: string; apiKey?: string; headers?: Record<string, string> } = {},
): Promise<Response> {
  const headers: Record<string, string> = { ...opts.headers };

  if (opts.body) headers['Content-Type'] = 'application/json';
  if (opts.token) headers['Authorization'] = `Bearer ${opts.token}`;
  if (opts.apiKey) headers['X-API-Key'] = opts.apiKey;

  return fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
}

/** MCP JSON-RPC helper — returns parsed JSON-RPC result from SSE stream. */
export async function mcpCall(
  apiKey: string,
  method: string,
  params: Record<string, unknown> = {},
  id: number = 1,
): Promise<any> {
  const res = await fetch(`${BASE_URL}/api/mcp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/event-stream',
      'X-API-Key': apiKey,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`MCP ${res.status}: ${text}`);
  }

  const text = await res.text();

  // Parse SSE: look for "data: {...}" line
  const dataLine = text.split('\n').find(l => l.startsWith('data: '));
  if (dataLine) {
    return JSON.parse(dataLine.slice(6));
  }

  // Fallback: try as plain JSON
  return JSON.parse(text);
}

/** MCP fire-and-forget (just consume the response) */
export async function mcpCallRaw(
  apiKey: string,
  method: string,
  params: Record<string, unknown> = {},
  id: number = 1,
): Promise<void> {
  const res = await fetch(`${BASE_URL}/api/mcp`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/event-stream',
      'X-API-Key': apiKey,
    },
    body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
  });
  // Consume the body to free resources
  await res.text();
}
