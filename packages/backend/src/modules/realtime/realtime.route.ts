import { Hono } from 'hono';
import type { AppContext } from '../../app.js';
import { verifyAdmin, verifyUser } from '../../middleware/auth.js';
import { successResponse, paginatedResponse } from '../../lib/response.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';
import { RealtimeChannelService } from './realtime-channel.service.js';
import { RealtimeMessageService } from './realtime-message.service.js';
import { RealtimeManager } from './realtime.manager.js';
import { deliverWebhooks } from './webhook-sender.js';

export const realtimeRoute = new Hono<AppContext>();
const channelService = RealtimeChannelService.getInstance();
const messageService = RealtimeMessageService.getInstance();
const realtimeManager = RealtimeManager.getInstance();

// ═══════════════════════════════════════════
//  Channels
// ═══════════════════════════════════════════

// GET /api/realtime/channels — List channels
realtimeRoute.get('/channels', verifyAdmin, async (c) => {
  const channels = await channelService.listChannels();
  return successResponse(c, channels);
});

// POST /api/realtime/channels — Create channel
realtimeRoute.post('/channels', verifyAdmin, async (c) => {
  const body = await c.req.json();
  const channel = await channelService.createChannel(body);
  return successResponse(c, channel, 201);
});

// GET /api/realtime/channels/:channelId — Get channel
realtimeRoute.get('/channels/:channelId', verifyAdmin, async (c) => {
  const channelId = c.req.param('channelId');
  const channel = await channelService.getChannel(channelId);
  return successResponse(c, channel);
});

// PATCH /api/realtime/channels/:channelId — Update channel
realtimeRoute.patch('/channels/:channelId', verifyAdmin, async (c) => {
  const channelId = c.req.param('channelId');
  const body = await c.req.json();
  const channel = await channelService.updateChannel(channelId, body);
  return successResponse(c, channel);
});

// DELETE /api/realtime/channels/:channelId — Delete channel
realtimeRoute.delete('/channels/:channelId', verifyAdmin, async (c) => {
  const channelId = c.req.param('channelId');
  await channelService.deleteChannel(channelId);
  return successResponse(c, { message: 'Channel deleted' });
});

// ═══════════════════════════════════════════
//  Messages
// ═══════════════════════════════════════════

// GET /api/realtime/channels/:channelId/messages — List messages
realtimeRoute.get('/channels/:channelId/messages', verifyAdmin, async (c) => {
  const channelId = c.req.param('channelId');
  const limit = Number(c.req.query('limit') ?? 50);
  const offset = Number(c.req.query('offset') ?? 0);

  const { messages, total } = await messageService.listMessages(channelId, { limit, offset });
  return paginatedResponse(c, messages, { limit, offset, total });
});

// GET /api/realtime/channels/:channelId/stats — Channel stats
realtimeRoute.get('/channels/:channelId/stats', verifyAdmin, async (c) => {
  const channelId = c.req.param('channelId');
  const stats = await messageService.getStats(channelId);
  return successResponse(c, stats);
});

// ═══════════════════════════════════════════
//  Publish (HTTP API — alternative to WebSocket)
// ═══════════════════════════════════════════

// POST /api/realtime/publish — Publish message via HTTP
realtimeRoute.post('/publish', verifyUser, async (c) => {
  const body = await c.req.json();
  const { channel, event, payload } = body;

  if (!channel || !event) {
    throw new AppError('channel and event are required', 400, ERROR_CODES.INVALID_INPUT);
  }

  const userId = c.get('user')?.id ?? null;
  const wsAudience = realtimeManager.publish(channel, event, payload, userId);

  // Check for webhook URLs on matching channel configs
  let whDelivered = 0;
  let whFailed = 0;

  const channelConfig = await channelService.listChannels().then(
    (channels) => channels.find((ch) => ch.enabled && channel.match(new RegExp(`^${ch.pattern.replace(/\*/g, '.*')}$`))),
  );

  if (channelConfig?.webhook_urls && channelConfig.webhook_urls.length > 0) {
    const result = await deliverWebhooks(channelConfig.webhook_urls, {
      channel,
      event,
      payload,
      sender_id: userId,
      timestamp: new Date().toISOString(),
    });
    whDelivered = result.delivered;
    whFailed = result.failed;
  }

  // Record message if channel config exists
  if (channelConfig) {
    await messageService.recordMessage({
      channel_id: channelConfig.id,
      event_name: event,
      payload: payload ?? {},
      sender_id: userId ?? undefined,
      ws_audience: wsAudience,
      wh_delivered: whDelivered,
      wh_failed: whFailed,
    });
  }

  return successResponse(c, {
    ws_audience: wsAudience,
    wh_delivered: whDelivered,
    wh_failed: whFailed,
  });
});

// ═══════════════════════════════════════════
//  Stats
// ═══════════════════════════════════════════

// GET /api/realtime/stats — Live connection stats
realtimeRoute.get('/stats', verifyAdmin, async (c) => {
  const stats = realtimeManager.getStats();
  return successResponse(c, stats);
});
