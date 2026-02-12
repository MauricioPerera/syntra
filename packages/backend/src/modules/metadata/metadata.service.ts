import { pool } from '../../db/client.js';

const APP_VERSION = '2.0.0';
const startedAt = Date.now();

interface ModuleInfo {
  name: string;
  status: 'enabled' | 'disabled';
  description: string;
}

export class MetadataService {
  private static instance: MetadataService;

  static getInstance(): MetadataService {
    if (!MetadataService.instance) {
      MetadataService.instance = new MetadataService();
    }
    return MetadataService.instance;
  }

  /**
   * Get system metadata: version, uptime, and high-level info.
   */
  async getSystemMetadata() {
    let dbStatus = 'disconnected';
    try {
      const client = await pool.connect();
      await client.query('SELECT 1');
      client.release();
      dbStatus = 'connected';
    } catch {
      dbStatus = 'error';
    }

    const uptimeMs = Date.now() - startedAt;

    return {
      version: APP_VERSION,
      uptime_ms: uptimeMs,
      uptime_human: this.formatUptime(uptimeMs),
      started_at: new Date(startedAt).toISOString(),
      database: dbStatus,
      modules: this.getModules().filter((m) => m.status === 'enabled').map((m) => m.name),
    };
  }

  /**
   * List all modules with their status.
   */
  getModules(): ModuleInfo[] {
    return [
      { name: 'auth', status: 'enabled', description: 'Authentication and authorization (JWT, OAuth, OTP)' },
      { name: 'database', status: 'enabled', description: 'Dynamic tables, records, and RPC' },
      { name: 'storage', status: 'enabled', description: 'File storage with S3/local backends' },
      { name: 'realtime', status: 'enabled', description: 'WebSocket channels and webhook delivery' },
      { name: 'ai', status: 'enabled', description: 'AI chat, embeddings, and image generation' },
      { name: 'deployments', status: 'enabled', description: 'Deployment tracking and management' },
      { name: 'secrets', status: 'enabled', description: 'Encrypted secrets and API key management' },
      { name: 'usage', status: 'enabled', description: 'MCP tool usage tracking and analytics' },
      { name: 'docs', status: 'enabled', description: 'API documentation' },
      { name: 'webhooks', status: 'enabled', description: 'Incoming webhook processing (Vercel, etc.)' },
      { name: 'functions', status: 'disabled', description: 'Serverless edge functions' },
      { name: 'schedules', status: 'disabled', description: 'Cron-based scheduled jobs' },
      { name: 'email', status: 'disabled', description: 'Transactional email sending' },
      { name: 'logs', status: 'disabled', description: 'Audit and system logs' },
    ];
  }

  private formatUptime(ms: number): string {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days}d ${hours % 24}h ${minutes % 60}m`;
    if (hours > 0) return `${hours}h ${minutes % 60}m ${seconds % 60}s`;
    if (minutes > 0) return `${minutes}m ${seconds % 60}s`;
    return `${seconds}s`;
  }
}
