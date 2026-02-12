interface ApiEndpoint {
  method: string;
  path: string;
  description: string;
  auth: 'admin' | 'user' | 'public' | 'api_key';
}

interface DocsSection {
  name: string;
  description: string;
  base_path: string;
  endpoints: ApiEndpoint[];
}

export class DocsService {
  private static instance: DocsService;

  static getInstance(): DocsService {
    if (!DocsService.instance) {
      DocsService.instance = new DocsService();
    }
    return DocsService.instance;
  }

  /**
   * Get the full documentation index.
   */
  getIndex() {
    return {
      title: 'Syntra API Documentation',
      version: '2.0.0',
      base_url: '/api',
      sections: this.getSections().map((s) => ({
        name: s.name,
        description: s.description,
        base_path: s.base_path,
        endpoint_count: s.endpoints.length,
      })),
    };
  }

  /**
   * Get documentation for a specific section.
   */
  getSection(sectionName: string): DocsSection | null {
    return this.getSections().find((s) => s.name === sectionName) ?? null;
  }

  /**
   * Get all available section names.
   */
  getSectionNames(): string[] {
    return this.getSections().map((s) => s.name);
  }

  private getSections(): DocsSection[] {
    return [
      {
        name: 'health',
        description: 'Health check endpoint',
        base_path: '/api/health',
        endpoints: [
          { method: 'GET', path: '/', description: 'Check system health and service status', auth: 'public' },
        ],
      },
      {
        name: 'auth',
        description: 'Authentication and user management',
        base_path: '/api/auth',
        endpoints: [
          { method: 'POST', path: '/signup', description: 'Register a new user', auth: 'public' },
          { method: 'POST', path: '/signin', description: 'Sign in with email and password', auth: 'public' },
          { method: 'POST', path: '/refresh', description: 'Refresh access token', auth: 'public' },
          { method: 'POST', path: '/signout', description: 'Sign out and invalidate token', auth: 'user' },
          { method: 'GET', path: '/me', description: 'Get current user profile', auth: 'user' },
          { method: 'POST', path: '/verify-email', description: 'Verify email with OTP', auth: 'public' },
          { method: 'POST', path: '/forgot-password', description: 'Request password reset', auth: 'public' },
          { method: 'POST', path: '/reset-password', description: 'Reset password with OTP', auth: 'public' },
          { method: 'GET', path: '/oauth/:provider', description: 'Initiate OAuth flow', auth: 'public' },
          { method: 'GET', path: '/oauth/:provider/callback', description: 'OAuth callback handler', auth: 'public' },
        ],
      },
      {
        name: 'database',
        description: 'Dynamic database management',
        base_path: '/api/database',
        endpoints: [
          { method: 'GET', path: '/tables', description: 'List all user tables', auth: 'admin' },
          { method: 'POST', path: '/tables', description: 'Create a new table', auth: 'admin' },
          { method: 'GET', path: '/tables/:tableName', description: 'Get table schema', auth: 'admin' },
          { method: 'DELETE', path: '/tables/:tableName', description: 'Delete a table', auth: 'admin' },
          { method: 'GET', path: '/records/:tableName', description: 'Query records', auth: 'user' },
          { method: 'POST', path: '/records/:tableName', description: 'Insert records', auth: 'user' },
          { method: 'PATCH', path: '/records/:tableName', description: 'Update records', auth: 'user' },
          { method: 'DELETE', path: '/records/:tableName', description: 'Delete records', auth: 'user' },
          { method: 'POST', path: '/rpc/:functionName', description: 'Call a database function', auth: 'user' },
        ],
      },
      {
        name: 'storage',
        description: 'File storage management',
        base_path: '/api/storage',
        endpoints: [
          { method: 'GET', path: '/buckets', description: 'List buckets', auth: 'admin' },
          { method: 'POST', path: '/buckets', description: 'Create a bucket', auth: 'admin' },
          { method: 'GET', path: '/buckets/:bucketId', description: 'Get bucket details', auth: 'admin' },
          { method: 'PATCH', path: '/buckets/:bucketId', description: 'Update bucket', auth: 'admin' },
          { method: 'DELETE', path: '/buckets/:bucketId', description: 'Delete a bucket', auth: 'admin' },
          { method: 'GET', path: '/objects/:bucketName', description: 'List objects in bucket', auth: 'user' },
          { method: 'POST', path: '/objects/:bucketName/:key', description: 'Upload an object', auth: 'user' },
          { method: 'GET', path: '/objects/:bucketName/:key', description: 'Download an object', auth: 'user' },
          { method: 'DELETE', path: '/objects/:bucketName/:key', description: 'Delete an object', auth: 'user' },
          { method: 'POST', path: '/signed/upload', description: 'Get signed upload URL', auth: 'user' },
          { method: 'POST', path: '/signed/download', description: 'Get signed download URL', auth: 'user' },
        ],
      },
      {
        name: 'realtime',
        description: 'Real-time channels and messaging',
        base_path: '/api/realtime',
        endpoints: [
          { method: 'GET', path: '/channels', description: 'List channels', auth: 'admin' },
          { method: 'POST', path: '/channels', description: 'Create a channel', auth: 'admin' },
          { method: 'POST', path: '/channels/:channelId/publish', description: 'Publish a message', auth: 'user' },
          { method: 'GET', path: '/ws', description: 'WebSocket connection endpoint', auth: 'user' },
        ],
      },
      {
        name: 'ai',
        description: 'AI inference (chat, embeddings, images)',
        base_path: '/api/ai',
        endpoints: [
          { method: 'POST', path: '/chat', description: 'Chat completion (streaming or non-streaming)', auth: 'user' },
          { method: 'POST', path: '/images', description: 'Generate images', auth: 'user' },
          { method: 'POST', path: '/embeddings', description: 'Generate embeddings', auth: 'user' },
          { method: 'GET', path: '/configs', description: 'List AI configs', auth: 'admin' },
          { method: 'POST', path: '/configs', description: 'Create AI config', auth: 'admin' },
          { method: 'GET', path: '/configs/:configId', description: 'Get AI config', auth: 'admin' },
          { method: 'PATCH', path: '/configs/:configId', description: 'Update AI config', auth: 'admin' },
          { method: 'DELETE', path: '/configs/:configId', description: 'Delete AI config', auth: 'admin' },
          { method: 'GET', path: '/usage', description: 'AI usage statistics', auth: 'admin' },
        ],
      },
      {
        name: 'vectors',
        description: 'Vector search and semantic similarity (pgvector)',
        base_path: '/api/ai/vectors',
        endpoints: [
          { method: 'GET', path: '/collections', description: 'List vector collections', auth: 'admin' },
          { method: 'POST', path: '/collections', description: 'Create a vector collection', auth: 'admin' },
          { method: 'GET', path: '/collections/:collectionId', description: 'Get collection details', auth: 'admin' },
          { method: 'DELETE', path: '/collections/:collectionId', description: 'Delete a collection', auth: 'admin' },
          { method: 'POST', path: '/collections/:collectionId/documents', description: 'Upsert documents (auto-generates embeddings)', auth: 'user' },
          { method: 'DELETE', path: '/collections/:collectionId/documents', description: 'Delete documents by IDs', auth: 'user' },
          { method: 'POST', path: '/search', description: 'Semantic search by text query', auth: 'user' },
          { method: 'POST', path: '/search-by-vector', description: 'Search by raw embedding vector', auth: 'user' },
        ],
      },
      {
        name: 'deployments',
        description: 'Deployment tracking and management',
        base_path: '/api/deployments',
        endpoints: [
          { method: 'GET', path: '/', description: 'List deployments (paginated)', auth: 'admin' },
          { method: 'POST', path: '/', description: 'Create a deployment', auth: 'admin' },
          { method: 'GET', path: '/:deploymentId', description: 'Get deployment details', auth: 'admin' },
          { method: 'PATCH', path: '/:deploymentId', description: 'Update deployment status', auth: 'admin' },
          { method: 'DELETE', path: '/:deploymentId', description: 'Delete a deployment', auth: 'admin' },
        ],
      },
      {
        name: 'secrets',
        description: 'Encrypted secrets and API key management',
        base_path: '/api/secrets',
        endpoints: [
          { method: 'GET', path: '/', description: 'List secrets (metadata only)', auth: 'admin' },
          { method: 'POST', path: '/', description: 'Create a secret', auth: 'admin' },
          { method: 'GET', path: '/:secretId', description: 'Get secret metadata', auth: 'admin' },
          { method: 'DELETE', path: '/:secretId', description: 'Delete a secret', auth: 'admin' },
          { method: 'POST', path: '/rotate-api-key', description: 'Rotate API key with optional grace period', auth: 'admin' },
        ],
      },
      {
        name: 'usage',
        description: 'MCP tool usage tracking and analytics',
        base_path: '/api/usage',
        endpoints: [
          { method: 'GET', path: '/', description: 'Aggregated usage stats by tool', auth: 'admin' },
          { method: 'GET', path: '/list', description: 'Paginated usage records', auth: 'admin' },
          { method: 'POST', path: '/', description: 'Record a tool usage event', auth: 'admin' },
        ],
      },
      {
        name: 'metadata',
        description: 'System metadata and module information',
        base_path: '/api/metadata',
        endpoints: [
          { method: 'GET', path: '/', description: 'Get system metadata (version, uptime)', auth: 'admin' },
          { method: 'GET', path: '/modules', description: 'List all modules with status', auth: 'admin' },
        ],
      },
      {
        name: 'webhooks',
        description: 'Incoming webhook processing',
        base_path: '/api/webhooks',
        endpoints: [
          { method: 'POST', path: '/vercel', description: 'Vercel deployment webhook', auth: 'public' },
        ],
      },
      {
        name: 'mcp',
        description: 'Model Context Protocol — AI agent integration (105 tools)',
        base_path: '/api/mcp',
        endpoints: [
          { method: 'POST', path: '/', description: 'MCP Streamable HTTP endpoint (JSON-RPC). Authenticate with X-API-Key header.', auth: 'api_key' },
        ],
      },
    ];
  }
}
