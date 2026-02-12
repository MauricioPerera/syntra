/**
 * Stress Test / Load Benchmark
 *
 * Progressively increases load to find saturation point and measure degradation.
 * Tests the full stack under increasing concurrent connections.
 *
 * Usage: bun benchmarks/bench-stress.ts
 */

import {
  BASE_URL, API_KEY, ADMIN_EMAIL, ADMIN_PASSWORD,
  benchConcurrent, computeStats, printTable, http, mcpCallRaw,
  type BenchResult,
} from './config.js';

let adminToken = '';
let apiKey = API_KEY;
const results: BenchResult[] = [];

async function setup() {
  console.log(`\nSyntra Stress Test`);
  console.log(`Target: ${BASE_URL}\n`);

  const loginRes = await http('POST', '/api/auth/admin/sessions', {
    body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });
  if (!loginRes.ok) {
    console.error('Login failed:', loginRes.status);
    process.exit(1);
  }
  const data = await loginRes.json() as any;
  adminToken = data.data?.accessToken ?? data.data?.access_token;

  if (!apiKey) {
    const rotateRes = await http('POST', '/api/secrets/rotate-api-key', { token: adminToken });
    if (rotateRes.ok) {
      const rd = await rotateRes.json() as any;
      apiKey = rd.data?.api_key ?? rd.data?.apiKey;
    }
    if (!apiKey) {
      console.error('No API key. Set BENCH_API_KEY.');
      process.exit(1);
    }
  }

  console.log('Setup OK\n');
}

// ── Stress profiles ──

async function stressHealth() {
  console.log('--- /api/health stress ---');
  for (const c of [1, 10, 25, 50, 100, 200]) {
    const total = c * 10; // 10 requests per worker
    const { latencies, errors } = await benchConcurrent(
      () => http('GET', '/api/health').then(r => { r.body?.cancel(); }),
      total, c,
    );
    const r = computeStats(`health @ ${c} conc (${total} req)`, latencies, errors);
    results.push(r);
    console.log(`  ${c.toString().padStart(3)} concurrent: avg ${r.avg_ms}ms | p99 ${r.p99_ms}ms | ${r.rps} rps | ${r.errors} errors`);
  }
}

async function stressJwtAuth() {
  console.log('\n--- JWT auth stress ---');
  for (const c of [1, 10, 25, 50, 100]) {
    const total = c * 10;
    const { latencies, errors } = await benchConcurrent(
      () => http('GET', '/api/auth/sessions/current', { token: adminToken }).then(r => { r.body?.cancel(); }),
      total, c,
    );
    const r = computeStats(`auth/session JWT @ ${c} conc`, latencies, errors);
    results.push(r);
    console.log(`  ${c.toString().padStart(3)} concurrent: avg ${r.avg_ms}ms | p99 ${r.p99_ms}ms | ${r.rps} rps | ${r.errors} errors`);
  }
}

async function stressDbRead() {
  console.log('\n--- DB read stress ---');
  for (const c of [1, 10, 25, 50, 100]) {
    const total = c * 10;
    const { latencies, errors } = await benchConcurrent(
      () => http('POST', '/api/database/sql', {
        token: adminToken,
        body: { query: 'SELECT 1 as ping' },
      }).then(r => { r.body?.cancel(); }),
      total, c,
    );
    const r = computeStats(`SQL SELECT 1 @ ${c} conc`, latencies, errors);
    results.push(r);
    console.log(`  ${c.toString().padStart(3)} concurrent: avg ${r.avg_ms}ms | p99 ${r.p99_ms}ms | ${r.rps} rps | ${r.errors} errors`);
  }
}

async function stressMcp() {
  console.log('\n--- MCP stress ---');
  for (const c of [1, 5, 10, 25, 50]) {
    const total = c * 10;
    const { latencies, errors } = await benchConcurrent(
      () => mcpCallRaw(apiKey, 'tools/call', {
        name: 'database_execute_sql',
        arguments: { query: 'SELECT 1' },
      }).then(r => { r.body?.cancel(); }),
      total, c,
    );
    const r = computeStats(`MCP sql @ ${c} conc`, latencies, errors);
    results.push(r);
    console.log(`  ${c.toString().padStart(3)} concurrent: avg ${r.avg_ms}ms | p99 ${r.p99_ms}ms | ${r.rps} rps | ${r.errors} errors`);
  }
}

async function stressMixed() {
  console.log('\n--- Mixed workload stress ---');
  const concurrency = 25;
  const totalPerType = 100;

  const requests = [
    // 40% health checks
    ...Array(40).fill(() => http('GET', '/api/health').then(r => { r.body?.cancel(); })),
    // 30% JWT auth calls
    ...Array(30).fill(() => http('GET', '/api/auth/sessions/current', { token: adminToken }).then(r => { r.body?.cancel(); })),
    // 20% DB reads
    ...Array(20).fill(() => http('POST', '/api/database/sql', {
      token: adminToken,
      body: { query: 'SELECT 1' },
    }).then(r => { r.body?.cancel(); })),
    // 10% MCP calls
    ...Array(10).fill(() => mcpCallRaw(apiKey, 'tools/call', {
      name: 'system_get_metadata',
      arguments: {},
    }).then(r => { r.body?.cancel(); })),
  ];

  let idx = 0;
  const { latencies, errors } = await benchConcurrent(
    () => {
      const fn = requests[idx % requests.length];
      idx++;
      return fn();
    },
    totalPerType,
    concurrency,
  );
  const r = computeStats(`Mixed workload @ ${concurrency} conc`, latencies, errors);
  results.push(r);
  console.log(`  avg ${r.avg_ms}ms | p99 ${r.p99_ms}ms | ${r.rps} rps | ${r.errors} errors`);
}

// ── Run ──

async function main() {
  await setup();

  await stressHealth();
  await stressJwtAuth();
  await stressDbRead();
  await stressMcp();
  await stressMixed();

  printTable(results);

  const totalReqs = results.reduce((s, r) => s + r.iterations, 0);
  const totalErrors = results.reduce((s, r) => s + r.errors, 0);
  console.log(`\nTotal: ${totalReqs} requests, ${totalErrors} errors (${((totalErrors / totalReqs) * 100).toFixed(2)}% error rate)`);
}

main().catch(console.error);
