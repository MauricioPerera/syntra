import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { withUsageTracking, toolResult } from '../middleware.js';
import { AiConfigService } from '../../modules/ai/ai-config.service.js';
import { AiUsageService } from '../../modules/ai/ai-usage.service.js';
import { VectorService } from '../../modules/ai/vector.service.js';
import { chatCompletion, generateEmbedding, generateImage } from '../../providers/ai/openrouter.provider.js';

export function registerAiTools(server: McpServer) {
  const configService = AiConfigService.getInstance();
  const usageService = AiUsageService.getInstance();
  const vectorService = VectorService.getInstance();

  // ── Inference ──

  server.tool(
    'ai_chat_completion',
    'Run a chat completion (non-streaming). Requires a config_id that defines the model.',
    {
      config_id: z.string().describe('AI config UUID'),
      messages: z.array(z.object({
        role: z.string().describe('Message role: system, user, or assistant'),
        content: z.string().describe('Message content'),
      })).describe('Chat messages array'),
      temperature: z.number().optional().describe('Sampling temperature (0-2)'),
      max_tokens: z.number().optional().describe('Max tokens to generate'),
    },
    (args) => withUsageTracking('ai_chat_completion', async () => {
      const config = await configService.getConfig(args.config_id);
      const result = await chatCompletion({
        model: config.model_id,
        messages: args.messages as any,
        temperature: args.temperature,
        max_tokens: args.max_tokens,
        system_prompt: config.system_prompt ?? undefined,
      });
      await usageService.recordUsage({
        config_id: args.config_id,
        model_id: result.model,
        input_tokens: result.usage.input_tokens,
        output_tokens: result.usage.output_tokens,
      });
      return toolResult(result);
    }),
  );

  server.tool(
    'ai_generate_image',
    'Generate images from a text prompt',
    {
      config_id: z.string().describe('AI config UUID (must be an image model)'),
      prompt: z.string().describe('Image generation prompt'),
      n: z.number().optional().describe('Number of images to generate'),
      size: z.string().optional().describe('Image size (e.g. "1024x1024")'),
    },
    (args) => withUsageTracking('ai_generate_image', async () => {
      const config = await configService.getConfig(args.config_id);
      const result = await generateImage({
        model: config.model_id,
        prompt: args.prompt,
        n: args.n,
        size: args.size,
      });
      await usageService.recordUsage({
        config_id: args.config_id,
        model_id: config.model_id,
        image_count: result.images.length,
      });
      return toolResult(result);
    }),
  );

  server.tool(
    'ai_generate_embedding',
    'Generate embeddings for text input',
    {
      config_id: z.string().describe('AI config UUID (must be an embedding model)'),
      input: z.union([z.string(), z.array(z.string())]).describe('Text or array of texts to embed'),
    },
    (args) => withUsageTracking('ai_generate_embedding', async () => {
      const config = await configService.getConfig(args.config_id);
      const result = await generateEmbedding(config.model_id, args.input);
      await usageService.recordUsage({
        config_id: args.config_id,
        model_id: config.model_id,
        input_tokens: result.usage.input_tokens,
      });
      return toolResult(result);
    }),
  );

  // ── AI Config (Admin) ──

  server.tool(
    'ai_list_configs',
    'List all AI model configurations',
    {},
    () => withUsageTracking('ai_list_configs', async () => {
      const result = await configService.listConfigs();
      return toolResult(result);
    }),
  );

  server.tool(
    'ai_create_config',
    'Create a new AI model configuration',
    {
      input_modality: z.string().describe('Input type (text, image, etc.)'),
      output_modality: z.string().describe('Output type (text, image, embedding, etc.)'),
      provider: z.string().describe('AI provider (openrouter, openai, etc.)'),
      model_id: z.string().describe('Model identifier (e.g. "anthropic/claude-3-opus")'),
      system_prompt: z.string().optional().describe('Default system prompt'),
    },
    (args) => withUsageTracking('ai_create_config', async () => {
      const result = await configService.createConfig(args);
      return toolResult(result);
    }),
  );

  server.tool(
    'ai_get_config',
    'Get an AI config by ID',
    {
      config_id: z.string().describe('AI config UUID'),
    },
    (args) => withUsageTracking('ai_get_config', async () => {
      const result = await configService.getConfig(args.config_id);
      return toolResult(result);
    }),
  );

  server.tool(
    'ai_update_config',
    'Update an AI config',
    {
      config_id: z.string().describe('AI config UUID'),
      input_modality: z.string().optional().describe('Input type'),
      output_modality: z.string().optional().describe('Output type'),
      provider: z.string().optional().describe('AI provider'),
      model_id: z.string().optional().describe('Model identifier'),
      system_prompt: z.string().optional().describe('System prompt'),
    },
    (args) => withUsageTracking('ai_update_config', async () => {
      const { config_id, ...updates } = args;
      const filtered: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(updates)) {
        if (v !== undefined) filtered[k] = v;
      }
      const result = await configService.updateConfig(config_id, filtered);
      return toolResult(result);
    }),
  );

  server.tool(
    'ai_delete_config',
    'Delete an AI config',
    {
      config_id: z.string().describe('AI config UUID'),
    },
    (args) => withUsageTracking('ai_delete_config', async () => {
      await configService.deleteConfig(args.config_id);
      return toolResult({ success: true });
    }),
  );

  // ── Vector Collections ──

  server.tool(
    'ai_list_collections',
    'List all vector collections',
    {},
    () => withUsageTracking('ai_list_collections', async () => {
      const result = await vectorService.listCollections();
      return toolResult(result);
    }),
  );

  server.tool(
    'ai_create_collection',
    'Create a new vector collection for semantic search',
    {
      name: z.string().describe('Collection name'),
      embedding_model: z.string().describe('Embedding model ID'),
      dimensions: z.number().describe('Vector dimensions (e.g. 1536, 3072)'),
      distance_metric: z.enum(['cosine', 'l2', 'inner_product']).optional().describe('Distance metric (default: cosine)'),
      metadata: z.record(z.string(), z.unknown()).optional().describe('Collection metadata'),
    },
    (args) => withUsageTracking('ai_create_collection', async () => {
      const result = await vectorService.createCollection(args as any);
      return toolResult(result);
    }),
  );

  server.tool(
    'ai_get_collection',
    'Get vector collection details',
    {
      collection_id: z.string().describe('Collection UUID'),
    },
    (args) => withUsageTracking('ai_get_collection', async () => {
      const result = await vectorService.getCollection(args.collection_id);
      return toolResult(result);
    }),
  );

  server.tool(
    'ai_delete_collection',
    'Delete a vector collection and all its documents',
    {
      collection_id: z.string().describe('Collection UUID'),
    },
    (args) => withUsageTracking('ai_delete_collection', async () => {
      await vectorService.deleteCollection(args.collection_id);
      return toolResult({ success: true });
    }),
  );

  // ── Vector Documents ──

  server.tool(
    'ai_upsert_documents',
    'Upsert documents into a vector collection. Embeddings are auto-generated.',
    {
      collection_id: z.string().describe('Collection UUID'),
      documents: z.array(z.object({
        content: z.string().describe('Document text content'),
        metadata: z.record(z.string(), z.unknown()).optional().describe('Document metadata'),
        id: z.string().optional().describe('Document ID (for upsert)'),
      })).describe('Documents to upsert'),
    },
    (args) => withUsageTracking('ai_upsert_documents', async () => {
      const result = await vectorService.upsertDocuments(args.collection_id, args.documents as any);
      return toolResult(result);
    }),
  );

  server.tool(
    'ai_delete_documents',
    'Delete documents from a collection by IDs',
    {
      collection_id: z.string().describe('Collection UUID'),
      ids: z.array(z.string()).describe('Document IDs to delete'),
    },
    (args) => withUsageTracking('ai_delete_documents', async () => {
      const result = await vectorService.deleteDocuments(args.collection_id, args.ids);
      return toolResult(result);
    }),
  );

  // ── Vector Search ──

  server.tool(
    'ai_vector_search',
    'Semantic search: find similar documents by text query',
    {
      collection_id: z.string().describe('Collection UUID'),
      query: z.string().describe('Search query text'),
      limit: z.number().optional().describe('Max results (default 10, max 100)'),
      filter: z.record(z.string(), z.unknown()).optional().describe('Metadata filter: {"key": "value"}'),
      include_content: z.boolean().optional().describe('Include document content (default true)'),
      include_vectors: z.boolean().optional().describe('Include embedding vectors (default false)'),
    },
    (args) => withUsageTracking('ai_vector_search', async () => {
      const result = await vectorService.search(args as any);
      return toolResult(result);
    }),
  );

  server.tool(
    'ai_vector_search_by_vector',
    'Search by raw embedding vector',
    {
      collection_id: z.string().describe('Collection UUID'),
      vector: z.array(z.number()).describe('Embedding vector'),
      limit: z.number().optional().describe('Max results (default 10, max 100)'),
      filter: z.record(z.string(), z.unknown()).optional().describe('Metadata filter'),
      include_content: z.boolean().optional().describe('Include document content'),
      include_vectors: z.boolean().optional().describe('Include embedding vectors'),
    },
    (args) => withUsageTracking('ai_vector_search_by_vector', async () => {
      const result = await vectorService.searchByVector(args as any);
      return toolResult(result);
    }),
  );
}
