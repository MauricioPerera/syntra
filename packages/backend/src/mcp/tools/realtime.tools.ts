import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { withUsageTracking, toolResult } from '../middleware.js';
import { RealtimeChannelService } from '../../modules/realtime/realtime-channel.service.js';
import { RealtimeMessageService } from '../../modules/realtime/realtime-message.service.js';
import { RealtimeManager } from '../../modules/realtime/realtime.manager.js';

export function registerRealtimeTools(server: McpServer) {
  const channelService = RealtimeChannelService.getInstance();
  const messageService = RealtimeMessageService.getInstance();
  const realtimeManager = RealtimeManager.getInstance();

  server.tool(
    'realtime_list_channels',
    'List all realtime channels',
    {},
    () => withUsageTracking('realtime_list_channels', async () => {
      const result = await channelService.listChannels();
      return toolResult(result);
    }),
  );

  server.tool(
    'realtime_get_channel',
    'Get a channel by ID',
    {
      channel_id: z.string().describe('Channel UUID'),
    },
    (args) => withUsageTracking('realtime_get_channel', async () => {
      const result = await channelService.getChannel(args.channel_id);
      return toolResult(result);
    }),
  );

  server.tool(
    'realtime_create_channel',
    'Create a new realtime channel',
    {
      pattern: z.string().describe('Channel pattern (e.g. "chat:*", "notifications")'),
      description: z.string().optional().describe('Channel description'),
      webhook_urls: z.array(z.string()).optional().describe('Webhook URLs to call on publish'),
      enabled: z.boolean().optional().describe('Enable the channel (default true)'),
    },
    (args) => withUsageTracking('realtime_create_channel', async () => {
      const result = await channelService.createChannel(args);
      return toolResult(result);
    }),
  );

  server.tool(
    'realtime_update_channel',
    'Update a channel',
    {
      channel_id: z.string().describe('Channel UUID'),
      pattern: z.string().optional().describe('Channel pattern'),
      description: z.string().optional().describe('Channel description'),
      webhook_urls: z.array(z.string()).optional().describe('Webhook URLs'),
      enabled: z.boolean().optional().describe('Enable/disable'),
    },
    (args) => withUsageTracking('realtime_update_channel', async () => {
      const { channel_id, ...data } = args;
      const filtered: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(data)) {
        if (v !== undefined) filtered[k] = v;
      }
      const result = await channelService.updateChannel(channel_id, filtered);
      return toolResult(result);
    }),
  );

  server.tool(
    'realtime_delete_channel',
    'Delete a channel',
    {
      channel_id: z.string().describe('Channel UUID'),
    },
    (args) => withUsageTracking('realtime_delete_channel', async () => {
      await channelService.deleteChannel(args.channel_id);
      return toolResult({ success: true });
    }),
  );

  server.tool(
    'realtime_list_messages',
    'List messages for a channel',
    {
      channel_id: z.string().describe('Channel UUID'),
      limit: z.number().optional().describe('Max results (default 50)'),
      offset: z.number().optional().describe('Offset for pagination'),
    },
    (args) => withUsageTracking('realtime_list_messages', async () => {
      const result = await messageService.listMessages(args.channel_id, {
        limit: args.limit,
        offset: args.offset,
      });
      return toolResult(result);
    }),
  );

  server.tool(
    'realtime_publish_message',
    'Publish a message to a channel via HTTP (WebSocket clients will receive it)',
    {
      channel: z.string().describe('Channel name to publish to'),
      event: z.string().describe('Event name'),
      payload: z.record(z.string(), z.unknown()).optional().describe('Message payload'),
    },
    (args) => withUsageTracking('realtime_publish_message', async () => {
      const wsAudience = realtimeManager.publish(args.channel, args.event, args.payload ?? {}, undefined as any);
      return toolResult({ ws_audience: wsAudience });
    }),
  );

  server.tool(
    'realtime_get_channel_stats',
    'Get message statistics for a channel',
    {
      channel_id: z.string().describe('Channel UUID'),
    },
    (args) => withUsageTracking('realtime_get_channel_stats', async () => {
      const result = await messageService.getStats(args.channel_id);
      return toolResult(result);
    }),
  );
}
