import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { registerAllTools } from './tools/index.js';

const POOL_SIZE = 10;
const MAX_POOL = 20;

const pool: McpServer[] = [];

function buildServer(): McpServer {
  const server = new McpServer({ name: 'syntra', version: '2.0.0' });
  registerAllTools(server);
  return server;
}

// Pre-warm pool at import time
for (let i = 0; i < POOL_SIZE; i++) {
  pool.push(buildServer());
}

/** Take a pre-warmed server from the pool (or create one if empty). */
export function acquireServer(): McpServer {
  return pool.pop() ?? buildServer();
}

/** Return a server to the pool for reuse. */
export function releaseServer(server: McpServer): void {
  if (pool.length < MAX_POOL) {
    pool.push(server);
  }
}

/** Create a fresh server (non-pooled, for one-off use). */
export function createMcpServer(): McpServer {
  return buildServer();
}
