import type { ServerWebSocket } from 'bun';
import { verifyAccessToken } from '../../lib/token.js';
import { logger } from '../../lib/logger.js';
import { createDedicatedClient } from '../../db/client.js';
import type pg from 'pg';

interface WsData {
  userId: string;
  email: string;
  role: string;
  channels: Set<string>;
}

/**
 * Realtime manager for Bun native WebSocket + pg_notify.
 * Manages client connections, room subscriptions, and PostgreSQL LISTEN/NOTIFY.
 */
export class RealtimeManager {
  private static instance: RealtimeManager;

  // channel pattern → set of connected WebSockets
  private rooms = new Map<string, Set<ServerWebSocket<WsData>>>();
  // All connected clients
  private clients = new Set<ServerWebSocket<WsData>>();
  // pg LISTEN client
  private pgClient: pg.Client | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;

  static getInstance(): RealtimeManager {
    if (!RealtimeManager.instance) {
      RealtimeManager.instance = new RealtimeManager();
    }
    return RealtimeManager.instance;
  }

  /**
   * Get the Bun WebSocket handler configuration.
   */
  getWebSocketHandler() {
    return {
      open: (ws: ServerWebSocket<WsData>) => {
        this.clients.add(ws);
        logger.debug({ userId: ws.data.userId }, 'ws:connected');
      },

      message: (ws: ServerWebSocket<WsData>, raw: string | Buffer) => {
        try {
          const msg = JSON.parse(typeof raw === 'string' ? raw : raw.toString());
          this.handleMessage(ws, msg);
        } catch {
          ws.send(JSON.stringify({ type: 'error', message: 'Invalid JSON' }));
        }
      },

      close: (ws: ServerWebSocket<WsData>) => {
        // Remove from all rooms
        for (const channel of ws.data.channels) {
          this.rooms.get(channel)?.delete(ws);
          if (this.rooms.get(channel)?.size === 0) {
            this.rooms.delete(channel);
          }
        }
        this.clients.delete(ws);
        logger.debug({ userId: ws.data.userId }, 'ws:disconnected');
      },

      drain: (_ws: ServerWebSocket<WsData>) => {
        // Backpressure relief — no-op for now
      },
    };
  }

  /**
   * Handle WebSocket upgrade request (called from Hono route).
   * Authenticates the user via token query parameter.
   */
  async upgradeRequest(server: any, req: Request): Promise<WsData | null> {
    const url = new URL(req.url);
    const token = url.searchParams.get('token');

    if (!token) return null;

    try {
      const payload = await verifyAccessToken(token);
      return {
        userId: payload.sub,
        email: payload.email,
        role: payload.role,
        channels: new Set(),
      };
    } catch {
      return null;
    }
  }

  /**
   * Handle incoming WebSocket messages.
   */
  private handleMessage(ws: ServerWebSocket<WsData>, msg: any) {
    switch (msg.type) {
      case 'subscribe':
        this.subscribe(ws, msg.channel);
        break;
      case 'unsubscribe':
        this.unsubscribe(ws, msg.channel);
        break;
      case 'publish':
        this.publish(msg.channel, msg.event, msg.payload, ws.data.userId);
        break;
      case 'ping':
        ws.send(JSON.stringify({ type: 'pong' }));
        break;
      default:
        ws.send(JSON.stringify({ type: 'error', message: `Unknown message type: ${msg.type}` }));
    }
  }

  /**
   * Subscribe a WebSocket to a channel.
   */
  private subscribe(ws: ServerWebSocket<WsData>, channel: string) {
    if (!channel) {
      ws.send(JSON.stringify({ type: 'error', message: 'Channel is required' }));
      return;
    }

    if (!this.rooms.has(channel)) {
      this.rooms.set(channel, new Set());
    }
    this.rooms.get(channel)!.add(ws);
    ws.data.channels.add(channel);

    ws.send(JSON.stringify({ type: 'subscribed', channel }));
    logger.debug({ userId: ws.data.userId, channel }, 'ws:subscribed');
  }

  /**
   * Unsubscribe a WebSocket from a channel.
   */
  private unsubscribe(ws: ServerWebSocket<WsData>, channel: string) {
    this.rooms.get(channel)?.delete(ws);
    if (this.rooms.get(channel)?.size === 0) {
      this.rooms.delete(channel);
    }
    ws.data.channels.delete(channel);

    ws.send(JSON.stringify({ type: 'unsubscribed', channel }));
  }

  /**
   * Publish a message to all subscribers of a channel.
   */
  publish(channel: string, event: string, payload: unknown, senderId?: string) {
    const room = this.rooms.get(channel);
    if (!room) return 0;

    const message = JSON.stringify({
      type: 'message',
      channel,
      event,
      payload,
      sender_id: senderId ?? null,
      timestamp: new Date().toISOString(),
    });

    let delivered = 0;
    for (const ws of room) {
      try {
        ws.send(message);
        delivered++;
      } catch {
        // Client disconnected
      }
    }
    return delivered;
  }

  /**
   * Start listening to PostgreSQL NOTIFY events.
   */
  async startPgNotifyListener(): Promise<void> {
    try {
      this.pgClient = await createDedicatedClient();
      await this.pgClient.connect();

      this.pgClient.on('notification', (msg) => {
        if (msg.channel === 'realtime' && msg.payload) {
          try {
            const data = JSON.parse(msg.payload);
            this.publish(data.channel, data.event, data.payload);
          } catch {
            logger.warn({ payload: msg.payload }, 'Invalid pg_notify payload');
          }
        }
      });

      this.pgClient.on('error', (err) => {
        logger.error({ err }, 'pg_notify connection error');
        this.scheduleReconnect();
      });

      this.pgClient.on('end', () => {
        logger.warn('pg_notify connection ended');
        this.scheduleReconnect();
      });

      await this.pgClient.query('LISTEN realtime');
      this.reconnectAttempts = 0;
      logger.info('pg_notify listener started');
    } catch (err) {
      logger.error({ err }, 'Failed to start pg_notify listener');
      this.scheduleReconnect();
    }
  }

  /**
   * Schedule reconnection with exponential backoff.
   */
  private scheduleReconnect() {
    if (this.reconnectTimer) return;

    const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 30_000);
    this.reconnectAttempts++;

    logger.info({ delay, attempt: this.reconnectAttempts }, 'Scheduling pg_notify reconnect');

    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = null;
      this.pgClient?.end().catch(() => {});
      this.pgClient = null;
      await this.startPgNotifyListener();
    }, delay);
  }

  /**
   * Get stats about connected clients and rooms.
   */
  getStats() {
    return {
      connected_clients: this.clients.size,
      active_channels: this.rooms.size,
      channels: Array.from(this.rooms.entries()).map(([channel, clients]) => ({
        channel,
        subscribers: clients.size,
      })),
    };
  }

  /**
   * Cleanup on shutdown.
   */
  async shutdown() {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.pgClient?.end().catch(() => {});
    for (const ws of this.clients) {
      ws.close(1001, 'Server shutting down');
    }
    this.clients.clear();
    this.rooms.clear();
  }
}
