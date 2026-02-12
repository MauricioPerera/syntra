/**
 * MCP Protocol Benchmarks
 *
 * Tests MCP endpoint performance: initialization, tool listing, tool calls.
 * Measures overhead of stateless MCP server creation per request.
 *
 * Usage: bun benchmarks/bench-mcp.ts
 */

import {
  BASE_URL, API_KEY, ADMIN_EMAIL, ADMIN_PASSWORD,
  ITERATIONS, WARMUP_ROUNDS,
  benchSequential, benchConcurrent, computeStats, printTable, http,
  mcpCall, mcpCallRaw,
  type BenchResult,
} from './config.js';

let apiKey = API_KEY;
const results: BenchResult[] = [];

async function setup() {
  console.log(`\nSyntra MCP Benchmark`);
  console.log(`Target: ${BASE_URL}/api/mcp`);
  console.log(`Iterations: ${ITERATIONS} (warmup: ${WARMUP_ROUNDS})\n`);

  if (!apiKey) {
    const loginRes = await http('POST', '/api/auth/admin/sessions', {
      body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
    });
    if (!loginRes.ok) {
      console.error('Admin login failed:', loginRes.status);
      process.exit(1);
    }
    const loginData = await loginRes.json() as any;
    const access_token = loginData.data?.accessToken ?? loginData.data?.access_token;

    const rotateRes = await http('POST', '/api/secrets/rotate-api-key', { token: access_token });
    if (rotateRes.ok) {
      const rd = await rotateRes.json() as any;
      apiKey = rd.data?.api_key ?? rd.data?.apiKey;
    }

    if (!apiKey) {
      console.error('No API key. Set BENCH_API_KEY.');
      process.exit(1);
    }
  }

  console.log(`API key: ${apiKey.slice(0, 10)}...`);

  // Verify MCP endpoint
  const initData = await mcpCall(apiKey, 'initialize', {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'bench', version: '1.0' },
  });

  console.log(`MCP server: ${initData.result?.serverInfo?.name} v${initData.result?.serverInfo?.version}`);
  console.log(`Protocol: ${initData.result?.protocolVersion}`);
}

// ── Benchmarks ──

async function benchInitialize() {
  const { latencies, errors } = await benchSequential(
    () => mcpCallRaw(apiKey, 'initialize', {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'bench', version: '1.0' },
    }),
    ITERATIONS,
  );
  results.push(computeStats('MCP initialize', latencies, errors));
}

async function benchToolsList() {
  const { latencies, errors } = await benchSequential(
    () => mcpCallRaw(apiKey, 'tools/list', {}),
    ITERATIONS,
  );
  results.push(computeStats('MCP tools/list (105 tools)', latencies, errors));
}

async function benchToolCallListTables() {
  const { latencies, errors } = await benchSequential(
    () => mcpCallRaw(apiKey, 'tools/call', {
      name: 'database_list_tables',
      arguments: {},
    }),
    ITERATIONS,
  );
  results.push(computeStats('MCP database_list_tables', latencies, errors));
}

async function benchToolCallListBuckets() {
  const { latencies, errors } = await benchSequential(
    () => mcpCallRaw(apiKey, 'tools/call', {
      name: 'storage_list_buckets',
      arguments: {},
    }),
    ITERATIONS,
  );
  results.push(computeStats('MCP storage_list_buckets', latencies, errors));
}

async function benchToolCallGetConfig() {
  const { latencies, errors } = await benchSequential(
    () => mcpCallRaw(apiKey, 'tools/call', {
      name: 'auth_get_config',
      arguments: {},
    }),
    ITERATIONS,
  );
  results.push(computeStats('MCP auth_get_config', latencies, errors));
}

async function benchToolCallSystemMetadata() {
  const { latencies, errors } = await benchSequential(
    () => mcpCallRaw(apiKey, 'tools/call', {
      name: 'system_get_metadata',
      arguments: {},
    }),
    ITERATIONS,
  );
  results.push(computeStats('MCP system_get_metadata', latencies, errors));
}

async function benchToolCallRawSql() {
  const { latencies, errors } = await benchSequential(
    () => mcpCallRaw(apiKey, 'tools/call', {
      name: 'database_execute_sql',
      arguments: { query: 'SELECT 1 as ping' },
    }),
    ITERATIONS,
  );
  results.push(computeStats('MCP database_execute_sql', latencies, errors));
}

async function benchToolCallCrudFlow() {
  const tableName = `_mcpbench_${Date.now()}`;

  // Create table via MCP
  await mcpCall(apiKey, 'tools/call', {
    name: 'database_create_table',
    arguments: {
      name: tableName,
      columns: [
        { name: 'id', type: 'uuid', primary_key: true, default_value: 'gen_random_uuid()' },
        { name: 'name', type: 'text', nullable: false },
      ],
    },
  });

  // Insert via MCP
  const { latencies: insLat, errors: insErr } = await benchSequential(
    () => mcpCallRaw(apiKey, 'tools/call', {
      name: 'database_insert_records',
      arguments: {
        table: tableName,
        records: [{ name: `mcp-bench-${Math.random()}` }],
      },
    }),
    ITERATIONS,
  );
  results.push(computeStats(`MCP insert ${tableName}`, insLat, insErr));

  // Select via MCP
  const { latencies: selLat, errors: selErr } = await benchSequential(
    () => mcpCallRaw(apiKey, 'tools/call', {
      name: 'database_select_records',
      arguments: { table: tableName, limit: 50 },
    }),
    ITERATIONS,
  );
  results.push(computeStats(`MCP select ${tableName} (50)`, selLat, selErr));

  // Cleanup
  await mcpCall(apiKey, 'tools/call', {
    name: 'database_drop_table',
    arguments: { table: tableName },
  });
}

async function benchMcpVsDirectComparison() {
  console.log('\n--- MCP vs Direct HTTP overhead ---\n');

  // Direct HTTP — login fresh
  const loginRes = await http('POST', '/api/auth/admin/sessions', {
    body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
  });
  const ld = await loginRes.json() as any;
  const access_token = ld.data?.accessToken ?? ld.data?.access_token;

  const { latencies: directLat } = await benchSequential(
    () => http('GET', '/api/database/tables', { token: access_token }).then(r => { r.body?.cancel(); }),
    ITERATIONS,
  );
  results.push(computeStats('[direct] GET /database/tables', directLat, 0));

  const { latencies: mcpLat } = await benchSequential(
    () => mcpCallRaw(apiKey, 'tools/call', {
      name: 'database_list_tables',
      arguments: {},
    }),
    ITERATIONS,
  );
  results.push(computeStats('[mcp]    database_list_tables', mcpLat, 0));

  const directAvg = directLat.reduce((a, b) => a + b, 0) / directLat.length;
  const mcpAvg = mcpLat.reduce((a, b) => a + b, 0) / mcpLat.length;
  const overhead = ((mcpAvg - directAvg) / directAvg * 100).toFixed(1);

  console.log(`  Direct HTTP avg: ${directAvg.toFixed(2)}ms`);
  console.log(`  MCP avg:         ${mcpAvg.toFixed(2)}ms`);
  console.log(`  MCP overhead:    ${overhead}%`);
}

async function benchConcurrentMcp() {
  for (const c of [5, 10, 25]) {
    const { latencies, errors } = await benchConcurrent(
      () => mcpCallRaw(apiKey, 'tools/call', {
        name: 'database_execute_sql',
        arguments: { query: 'SELECT 1' },
      }),
      100,
      c,
    );
    results.push(computeStats(`MCP sql SELECT 1 (${c} conc)`, latencies, errors));
  }
}

// ── Run ──

async function main() {
  await setup();

  console.log('\n--- MCP sequential benchmarks ---\n');

  await benchInitialize();
  await benchToolsList();
  await benchToolCallListTables();
  await benchToolCallListBuckets();
  await benchToolCallGetConfig();
  await benchToolCallSystemMetadata();
  await benchToolCallRawSql();
  await benchToolCallCrudFlow();

  await benchMcpVsDirectComparison();

  console.log('\n--- MCP concurrency benchmarks ---\n');

  await benchConcurrentMcp();

  // Summary
  printTable(results);

  console.log(`\nDone. ${results.reduce((s, r) => s + r.iterations, 0)} total requests.`);
}

main().catch(console.error);
