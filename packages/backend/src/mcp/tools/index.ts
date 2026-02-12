import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { registerAuthTools } from './auth.tools.js';
import { registerDatabaseTools } from './database.tools.js';
import { registerStorageTools } from './storage.tools.js';
import { registerAiTools } from './ai.tools.js';
import { registerRealtimeTools } from './realtime.tools.js';
import { registerFunctionsTools } from './functions.tools.js';
import { registerSchedulesTools } from './schedules.tools.js';
import { registerSecretsTools } from './secrets.tools.js';
import { registerSystemTools } from './system.tools.js';
import { registerUsageTools } from './usage.tools.js';

export function registerAllTools(server: McpServer) {
  registerAuthTools(server);
  registerDatabaseTools(server);
  registerStorageTools(server);
  registerAiTools(server);
  registerRealtimeTools(server);
  registerFunctionsTools(server);
  registerSchedulesTools(server);
  registerSecretsTools(server);
  registerSystemTools(server);
  registerUsageTools(server);
}
