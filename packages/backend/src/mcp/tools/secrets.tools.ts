import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { withUsageTracking, toolResult } from '../middleware.js';
import { SecretService } from '../../modules/secrets/secret.service.js';

export function registerSecretsTools(server: McpServer) {
  const secretService = SecretService.getInstance();

  server.tool(
    'secrets_list',
    'List all secrets (metadata only, values are not exposed)',
    {},
    () => withUsageTracking('secrets_list', async () => {
      const result = await secretService.listSecrets();
      return toolResult(result);
    }),
  );

  server.tool(
    'secrets_create',
    'Create a new encrypted secret',
    {
      key: z.string().describe('Secret key name'),
      value: z.string().describe('Secret value (will be encrypted at rest)'),
      expires_at: z.string().optional().describe('Expiration date (ISO 8601)'),
    },
    (args) => withUsageTracking('secrets_create', async () => {
      const result = await secretService.createSecret(
        args.key,
        args.value,
        { expiresAt: args.expires_at ? new Date(args.expires_at) : undefined },
      );
      return toolResult(result);
    }),
  );

  server.tool(
    'secrets_delete',
    'Delete a secret by ID',
    {
      secret_id: z.string().describe('Secret UUID'),
    },
    (args) => withUsageTracking('secrets_delete', async () => {
      await secretService.deleteSecret(args.secret_id);
      return toolResult({ success: true });
    }),
  );

  server.tool(
    'secrets_rotate_api_key',
    'Rotate the project API key with an optional grace period',
    {
      grace_period_ms: z.number().optional().describe('Grace period in ms during which both old and new keys work'),
    },
    (args) => withUsageTracking('secrets_rotate_api_key', async () => {
      const newKey = await secretService.rotateApiKey(args.grace_period_ms);
      return toolResult({ api_key: newKey });
    }),
  );
}
