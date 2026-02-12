import { Hono } from 'hono';
import type { AppContext } from '../../app.js';
import { verifyUser, verifyAdmin } from '../../middleware/auth.js';
import { successResponse, paginatedResponse } from '../../lib/response.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';
import { AiConfigService } from './ai-config.service.js';
import { AiUsageService } from './ai-usage.service.js';
import { VectorService } from './vector.service.js';
import {
  chatCompletion,
  chatCompletionStream,
  generateEmbedding,
  generateImage,
} from '../../providers/ai/openrouter.provider.js';

export const aiRoute = new Hono<AppContext>();
const configService = AiConfigService.getInstance();
const usageService = AiUsageService.getInstance();
const vectorService = VectorService.getInstance();

// ═══════════════════════════════════════════
//  Chat Completion
// ═══════════════════════════════════════════

// POST /api/ai/chat — Chat completion (streaming or non-streaming)
aiRoute.post('/chat', verifyUser, async (c) => {
  const body = await c.req.json();
  const { config_id, messages, temperature, max_tokens, stream } = body;

  if (!config_id || !Array.isArray(messages) || messages.length === 0) {
    throw new AppError('config_id and messages are required', 400, ERROR_CODES.INVALID_INPUT);
  }

  const config = await configService.getConfig(config_id);
  const userId = c.get('user')?.id;

  if (stream) {
    // SSE streaming response
    const sseStream = chatCompletionStream({
      model: config.model_id,
      messages,
      temperature,
      max_tokens,
      system_prompt: config.system_prompt ?? undefined,
    });

    // Record usage estimate (actual tokens come in stream — we record approximate)
    usageService.recordUsage({
      config_id,
      user_id: userId,
      model_id: config.model_id,
      input_tokens: messages.reduce((acc: number, m: any) => acc + (m.content?.length ?? 0) / 4, 0),
    }).catch(() => {}); // Fire-and-forget

    return new Response(sseStream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    });
  }

  // Non-streaming
  const result = await chatCompletion({
    model: config.model_id,
    messages,
    temperature,
    max_tokens,
    system_prompt: config.system_prompt ?? undefined,
  });

  await usageService.recordUsage({
    config_id,
    user_id: userId,
    model_id: result.model,
    input_tokens: result.usage.input_tokens,
    output_tokens: result.usage.output_tokens,
  });

  return successResponse(c, result);
});

// ═══════════════════════════════════════════
//  Image Generation
// ═══════════════════════════════════════════

// POST /api/ai/images — Generate images
aiRoute.post('/images', verifyUser, async (c) => {
  const body = await c.req.json();
  const { config_id, prompt, n, size } = body;

  if (!config_id || !prompt) {
    throw new AppError('config_id and prompt are required', 400, ERROR_CODES.INVALID_INPUT);
  }

  const config = await configService.getConfig(config_id);
  const userId = c.get('user')?.id;

  const result = await generateImage({
    model: config.model_id,
    prompt,
    n,
    size,
  });

  await usageService.recordUsage({
    config_id,
    user_id: userId,
    model_id: config.model_id,
    image_count: result.images.length,
  });

  return successResponse(c, result);
});

// ═══════════════════════════════════════════
//  Embeddings
// ═══════════════════════════════════════════

// POST /api/ai/embeddings — Generate embeddings
aiRoute.post('/embeddings', verifyUser, async (c) => {
  const body = await c.req.json();
  const { config_id, input } = body;

  if (!config_id || !input) {
    throw new AppError('config_id and input are required', 400, ERROR_CODES.INVALID_INPUT);
  }

  const config = await configService.getConfig(config_id);
  const userId = c.get('user')?.id;

  const result = await generateEmbedding(config.model_id, input);

  await usageService.recordUsage({
    config_id,
    user_id: userId,
    model_id: config.model_id,
    input_tokens: result.usage.input_tokens,
  });

  return successResponse(c, result);
});

// ═══════════════════════════════════════════
//  AI Config (Admin)
// ═══════════════════════════════════════════

// GET /api/ai/configs — List configs
aiRoute.get('/configs', verifyAdmin, async (c) => {
  const configs = await configService.listConfigs();
  return successResponse(c, configs);
});

// POST /api/ai/configs — Create config
aiRoute.post('/configs', verifyAdmin, async (c) => {
  const body = await c.req.json();
  const config = await configService.createConfig(body);
  return successResponse(c, config, 201);
});

// GET /api/ai/configs/:configId — Get config
aiRoute.get('/configs/:configId', verifyAdmin, async (c) => {
  const configId = c.req.param('configId');
  const config = await configService.getConfig(configId);
  return successResponse(c, config);
});

// PATCH /api/ai/configs/:configId — Update config
aiRoute.patch('/configs/:configId', verifyAdmin, async (c) => {
  const configId = c.req.param('configId');
  const body = await c.req.json();
  const config = await configService.updateConfig(configId, body);
  return successResponse(c, config);
});

// DELETE /api/ai/configs/:configId — Delete config
aiRoute.delete('/configs/:configId', verifyAdmin, async (c) => {
  const configId = c.req.param('configId');
  await configService.deleteConfig(configId);
  return successResponse(c, { message: 'AI config deleted' });
});

// ═══════════════════════════════════════════
//  Usage Stats
// ═══════════════════════════════════════════

// GET /api/ai/usage — Usage stats
aiRoute.get('/usage', verifyAdmin, async (c) => {
  const configId = c.req.query('config_id');
  const userId = c.req.query('user_id');
  const stats = await usageService.getUsageStats({
    config_id: configId ?? undefined,
    user_id: userId ?? undefined,
  });
  return successResponse(c, stats);
});

// GET /api/ai/usage/list — Usage records
aiRoute.get('/usage/list', verifyAdmin, async (c) => {
  const limit = Number(c.req.query('limit') ?? 50);
  const offset = Number(c.req.query('offset') ?? 0);
  const configId = c.req.query('config_id');

  const { records, total } = await usageService.listUsage({
    limit, offset, config_id: configId ?? undefined,
  });
  return paginatedResponse(c, records, { limit, offset, total });
});

// ═══════════════════════════════════════════
//  Vector Search
// ═══════════════════════════════════════════

// GET /api/ai/vectors/collections — List collections
aiRoute.get('/vectors/collections', verifyAdmin, async (c) => {
  const collections = await vectorService.listCollections();
  return successResponse(c, collections);
});

// POST /api/ai/vectors/collections — Create collection
aiRoute.post('/vectors/collections', verifyAdmin, async (c) => {
  const body = await c.req.json();
  const { name, embedding_model, dimensions, distance_metric, metadata } = body;

  if (!name || !embedding_model || !dimensions) {
    throw new AppError('name, embedding_model, and dimensions are required', 400, ERROR_CODES.INVALID_INPUT);
  }

  if (distance_metric && !['cosine', 'l2', 'inner_product'].includes(distance_metric)) {
    throw new AppError('distance_metric must be cosine, l2, or inner_product', 400, ERROR_CODES.INVALID_INPUT);
  }

  const collection = await vectorService.createCollection({
    name,
    embedding_model,
    dimensions,
    distance_metric,
    metadata,
  });
  return successResponse(c, collection, 201);
});

// GET /api/ai/vectors/collections/:collectionId — Get collection
aiRoute.get('/vectors/collections/:collectionId', verifyAdmin, async (c) => {
  const collectionId = c.req.param('collectionId');
  const collection = await vectorService.getCollection(collectionId);
  return successResponse(c, collection);
});

// DELETE /api/ai/vectors/collections/:collectionId — Delete collection
aiRoute.delete('/vectors/collections/:collectionId', verifyAdmin, async (c) => {
  const collectionId = c.req.param('collectionId');
  await vectorService.deleteCollection(collectionId);
  return successResponse(c, { message: 'Collection deleted' });
});

// POST /api/ai/vectors/collections/:collectionId/documents — Upsert documents
aiRoute.post('/vectors/collections/:collectionId/documents', verifyUser, async (c) => {
  const collectionId = c.req.param('collectionId');
  const body = await c.req.json();
  const { documents } = body;

  if (!Array.isArray(documents) || documents.length === 0) {
    throw new AppError('documents array is required and must not be empty', 400, ERROR_CODES.INVALID_INPUT);
  }

  for (const doc of documents) {
    if (!doc.content || typeof doc.content !== 'string') {
      throw new AppError('Each document must have a content string', 400, ERROR_CODES.INVALID_INPUT);
    }
  }

  const results = await vectorService.upsertDocuments(collectionId, documents);
  return successResponse(c, results, 201);
});

// DELETE /api/ai/vectors/collections/:collectionId/documents — Delete documents
aiRoute.delete('/vectors/collections/:collectionId/documents', verifyUser, async (c) => {
  const collectionId = c.req.param('collectionId');
  const body = await c.req.json();
  const { ids } = body;

  if (!Array.isArray(ids) || ids.length === 0) {
    throw new AppError('ids array is required and must not be empty', 400, ERROR_CODES.INVALID_INPUT);
  }

  const deleted = await vectorService.deleteDocuments(collectionId, ids);
  return successResponse(c, deleted);
});

// POST /api/ai/vectors/search — Semantic search by text query
aiRoute.post('/vectors/search', verifyUser, async (c) => {
  const body = await c.req.json();
  const { collection_id, query, limit, filter, include_content, include_vectors } = body;

  if (!collection_id || !query) {
    throw new AppError('collection_id and query are required', 400, ERROR_CODES.INVALID_INPUT);
  }

  const results = await vectorService.search({
    collection_id,
    query,
    limit,
    filter,
    include_content,
    include_vectors,
  });
  return successResponse(c, results);
});

// POST /api/ai/vectors/search-by-vector — Search by raw vector
aiRoute.post('/vectors/search-by-vector', verifyUser, async (c) => {
  const body = await c.req.json();
  const { collection_id, vector, limit, filter, include_content, include_vectors } = body;

  if (!collection_id || !Array.isArray(vector)) {
    throw new AppError('collection_id and vector array are required', 400, ERROR_CODES.INVALID_INPUT);
  }

  const results = await vectorService.searchByVector({
    collection_id,
    vector,
    limit,
    filter,
    include_content,
    include_vectors,
  });
  return successResponse(c, results);
});
