#!/usr/bin/env bun
/**
 * Syntra Benchmark Runner
 *
 * Usage:
 *   bun benchmarks/run.ts              # Run all benchmarks
 *   bun benchmarks/run.ts http         # HTTP API only
 *   bun benchmarks/run.ts mcp          # MCP protocol only
 *   bun benchmarks/run.ts internals    # Internal functions only
 *   bun benchmarks/run.ts stress       # Stress test only
 *   bun benchmarks/run.ts http mcp     # Multiple suites
 *
 * Environment:
 *   BENCH_URL=http://localhost:7130     # Server URL
 *   BENCH_API_KEY=ik_...               # API key (auto-rotated if empty)
 *   BENCH_ADMIN_EMAIL=admin@...        # Admin credentials
 *   BENCH_ADMIN_PASSWORD=...
 */

const SUITES: Record<string, string> = {
  internals: 'bench-internals.ts',
  http: 'bench-http.ts',
  mcp: 'bench-mcp.ts',
  stress: 'bench-stress.ts',
};

const args = process.argv.slice(2).filter(a => !a.startsWith('-'));
const selected = args.length > 0 ? args : Object.keys(SUITES);

const invalid = selected.filter(s => !SUITES[s]);
if (invalid.length > 0) {
  console.error(`Unknown suite(s): ${invalid.join(', ')}`);
  console.error(`Available: ${Object.keys(SUITES).join(', ')}`);
  process.exit(1);
}

console.log('╔══════════════════════════════════════╗');
console.log('║      Syntra Benchmark Suite          ║');
console.log('╚══════════════════════════════════════╝');
console.log(`\nSuites: ${selected.join(', ')}`);
console.log(`Time: ${new Date().toISOString()}`);
console.log(`Runtime: Bun ${Bun.version}`);
console.log(`Platform: ${process.platform} ${process.arch}`);

const startAll = performance.now();

for (const suite of selected) {
  console.log(`\n${'═'.repeat(50)}`);
  console.log(`  Running: ${suite}`);
  console.log(`${'═'.repeat(50)}`);

  const file = `${import.meta.dir}/${SUITES[suite]}`;
  const proc = Bun.spawn(['bun', file], {
    stdio: ['inherit', 'inherit', 'inherit'],
    env: { ...process.env },
  });
  const exitCode = await proc.exited;

  if (exitCode !== 0) {
    console.error(`\nSuite "${suite}" failed with exit code ${exitCode}`);
  }
}

const elapsed = ((performance.now() - startAll) / 1000).toFixed(1);
console.log(`\n${'═'.repeat(50)}`);
console.log(`  All done in ${elapsed}s`);
console.log(`${'═'.repeat(50)}`);
