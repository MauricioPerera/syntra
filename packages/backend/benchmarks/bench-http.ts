/**
 * HTTP API Benchmarks
 *
 * Tests raw HTTP endpoint performance for core Syntra operations.
 * Requires a running Syntra server.
 *
 * Usage: bun benchmarks/bench-http.ts
 */

import {
  BASE_URL, API_KEY, ADMIN_EMAIL, ADMIN_PASSWORD,
  ITERATIONS, WARMUP_ROUNDS,
  benchSequential, benchConcurrent, computeStats, printTable, http,
  type BenchResult,
} from './config.js';

let adminToken = '';
let apiKey = API_KEY;
const results: BenchResult[] = [];

// ── Setup ──

async function setup() {
  console.log(`\nSyntra HTTP Benchmark`);
  console.log(`Target: ${BASE_URL}`);
  console.log(`Iterations: ${ITERATIONS} (warmup: ${WARMUP_ROUNDS})\n`);

  // Login to get admin token
  const loginRes = await http('POST', '/api/auth/admin/sessions', {
    body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });

  if (!loginRes.ok) {
    console.error('Admin login failed:', loginRes.status, await loginRes.text());
    process.exit(1);
  }

  const loginData = await loginRes.json() as any;
  adminToken = loginData.data?.accessToken ?? loginData.data?.access_token;
  console.log('Admin login OK');

  // Get or ensure API key
  if (!apiKey) {
    const rotateRes = await http('POST', '/api/secrets/rotate-api-key', { token: adminToken });
    if (rotateRes.ok) {
      const rotated = await rotateRes.json() as any;
      apiKey = rotated.data?.api_key ?? rotated.data?.apiKey;
    }

    if (!apiKey) {
      console.error('No API key available. Set BENCH_API_KEY env var.');
      process.exit(1);
    }
  }

  console.log(`API key: ${apiKey.slice(0, 10)}...`);
}

// ── Benchmark definitions ──

async function benchHealth() {
  const { latencies, errors } = await benchSequential(
    () => http('GET', '/api/health').then(r => { r.body?.cancel(); }),
    ITERATIONS,
  );
  results.push(computeStats('GET /api/health', latencies, errors));
}

async function benchDocs() {
  const { latencies, errors } = await benchSequential(
    () => http('GET', '/api/docs').then(r => { r.body?.cancel(); }),
    ITERATIONS,
  );
  results.push(computeStats('GET /api/docs', latencies, errors));
}

async function benchAdminLogin() {
  const { latencies, errors } = await benchSequential(
    () => http('POST', '/api/auth/admin/sessions', {
      body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    }).then(r => { r.body?.cancel(); }),
    Math.min(ITERATIONS, 50), // fewer iterations — argon2 is intentionally slow
  );
  results.push(computeStats('POST /auth/admin/sessions (argon2)', latencies, errors));
}

async function benchJwtAuth() {
  const { latencies, errors } = await benchSequential(
    () => http('GET', '/api/auth/sessions/current', { token: adminToken }).then(r => { r.body?.cancel(); }),
    ITERATIONS,
  );
  results.push(computeStats('GET /auth/session (JWT)', latencies, errors));
}

async function benchApiKeyAuth() {
  const { latencies, errors } = await benchSequential(
    () => http('GET', '/api/secrets', { apiKey }).then(r => { r.body?.cancel(); }),
    ITERATIONS,
  );
  results.push(computeStats('GET /secrets (API key auth)', latencies, errors));
}

async function benchListTables() {
  const { latencies, errors } = await benchSequential(
    () => http('GET', '/api/database/tables', { token: adminToken }).then(r => { r.body?.cancel(); }),
    ITERATIONS,
  );
  results.push(computeStats('GET /database/tables', latencies, errors));
}

async function benchListBuckets() {
  const { latencies, errors } = await benchSequential(
    () => http('GET', '/api/storage/buckets', { token: adminToken }).then(r => { r.body?.cancel(); }),
    ITERATIONS,
  );
  results.push(computeStats('GET /storage/buckets', latencies, errors));
}

async function benchDbCrud() {
  const tableName = `_bench_${Date.now()}`;

  // Create test table
  await http('POST', '/api/database/tables', {
    token: adminToken,
    body: {
      name: tableName,
      columns: [
        { name: 'id', type: 'uuid', primary_key: true, default_value: 'gen_random_uuid()' },
        { name: 'title', type: 'text', nullable: false },
        { name: 'value', type: 'integer', default_value: '0' },
      ],
    },
  });

  // Insert benchmark
  const { latencies: insertLat, errors: insertErr } = await benchSequential(
    () => http('POST', `/api/database/${tableName}/records`, {
      token: adminToken,
      body: { records: [{ title: `bench-${Math.random()}`, value: Math.floor(Math.random() * 1000) }] },
    }).then(r => { r.body?.cancel(); }),
    ITERATIONS,
  );
  results.push(computeStats(`INSERT /database/${tableName}`, insertLat, insertErr));

  // Select benchmark
  const { latencies: selectLat, errors: selectErr } = await benchSequential(
    () => http('GET', `/api/database/${tableName}/records?limit=50`, {
      token: adminToken,
    }).then(r => { r.body?.cancel(); }),
    ITERATIONS,
  );
  results.push(computeStats(`SELECT /database/${tableName} (50)`, selectLat, selectErr));

  // Raw SQL benchmark
  const { latencies: sqlLat, errors: sqlErr } = await benchSequential(
    () => http('POST', '/api/database/sql', {
      token: adminToken,
      body: { query: `SELECT count(*) FROM "${tableName}"` },
    }).then(r => { r.body?.cancel(); }),
    ITERATIONS,
  );
  results.push(computeStats('POST /database/sql (count)', sqlLat, sqlErr));

  // Cleanup
  await http('DELETE', `/api/database/tables/${tableName}`, { token: adminToken });
}

async function benchConcurrentHealth() {
  for (const c of [10, 25, 50]) {
    const { latencies, errors } = await benchConcurrent(
      () => http('GET', '/api/health').then(r => { r.body?.cancel(); }),
      200,
      c,
    );
    results.push(computeStats(`GET /health (${c} concurrent)`, latencies, errors));
  }
}

async function benchConcurrentJwt() {
  for (const c of [10, 25]) {
    const { latencies, errors } = await benchConcurrent(
      () => http('GET', '/api/auth/sessions/current', { token: adminToken }).then(r => { r.body?.cancel(); }),
      200,
      c,
    );
    results.push(computeStats(`GET /auth/session JWT (${c} conc)`, latencies, errors));
  }
}

// ── Run ──

async function main() {
  await setup();

  console.log('\n--- Sequential benchmarks ---\n');

  await benchHealth();
  await benchDocs();
  await benchAdminLogin();
  await benchJwtAuth();
  await benchApiKeyAuth();
  await benchListTables();
  await benchListBuckets();
  await benchDbCrud();

  console.log('\n--- Concurrency benchmarks ---\n');

  await benchConcurrentHealth();
  await benchConcurrentJwt();

  // Summary
  printTable(results);

  console.log(`\nDone. ${results.reduce((s, r) => s + r.iterations, 0)} total requests.`);
}

main().catch(console.error);
