import { db } from '../../db/client.js';
import { pool } from '../../db/client.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';
import { generateEmbedding } from '../../providers/ai/openrouter.provider.js';

type DistanceMetric = 'cosine' | 'l2' | 'inner_product';

const DISTANCE_OPERATORS: Record<DistanceMetric, string> = {
  cosine: '<=>',
  l2: '<->',
  inner_product: '<#>',
};

const HNSW_OPS_CLASS: Record<DistanceMetric, string> = {
  cosine: 'vector_cosine_ops',
  l2: 'vector_l2_ops',
  inner_product: 'vector_ip_ops',
};

export class VectorService {
  private static instance: VectorService;

  static getInstance(): VectorService {
    if (!VectorService.instance) {
      VectorService.instance = new VectorService();
    }
    return VectorService.instance;
  }

  // ── Collections ────────────────────────────────────

  async listCollections() {
    return db.selectFrom('ai.collections').selectAll().orderBy('created_at', 'desc').execute();
  }

  async getCollection(id: string) {
    const collection = await db
      .selectFrom('ai.collections')
      .selectAll()
      .where('id', '=', id)
      .executeTakeFirst();
    if (!collection) {
      throw new AppError('Vector collection not found', 404, ERROR_CODES.VECTOR_COLLECTION_NOT_FOUND);
    }
    return collection;
  }

  async createCollection(data: {
    name: string;
    embedding_model: string;
    dimensions: number;
    distance_metric?: DistanceMetric;
    metadata?: Record<string, unknown>;
  }) {
    const metric = data.distance_metric ?? 'cosine';

    // Check uniqueness
    const existing = await db
      .selectFrom('ai.collections')
      .select('id')
      .where('name', '=', data.name)
      .executeTakeFirst();
    if (existing) {
      throw new AppError(`Collection "${data.name}" already exists`, 409, ERROR_CODES.VECTOR_COLLECTION_ALREADY_EXISTS);
    }

    const collection = await db
      .insertInto('ai.collections')
      .values({
        name: data.name,
        embedding_model: data.embedding_model,
        dimensions: data.dimensions,
        distance_metric: metric,
        metadata: data.metadata ?? {},
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    // Create HNSW index for this collection's dimensions and metric
    const opsClass = HNSW_OPS_CLASS[metric];
    const indexName = `idx_vectors_${collection.id.replace(/-/g, '_')}`;
    await pool.query(`
      CREATE INDEX IF NOT EXISTS ${indexName}
      ON ai.documents
      USING hnsw ((embedding::vector(${data.dimensions})) ${opsClass})
      WHERE collection_id = '${collection.id}'
    `);

    return collection;
  }

  async deleteCollection(id: string) {
    await this.getCollection(id);

    // Drop the HNSW index
    const indexName = `idx_vectors_${id.replace(/-/g, '_')}`;
    await pool.query(`DROP INDEX IF EXISTS ai.${indexName}`);

    await db.deleteFrom('ai.collections').where('id', '=', id).execute();
  }

  // ── Documents ──────────────────────────────────────

  async upsertDocuments(
    collectionId: string,
    documents: Array<{ content: string; metadata?: Record<string, unknown>; id?: string }>,
  ) {
    const collection = await this.getCollection(collectionId);

    // Generate embeddings for all documents in a single batch
    const contents = documents.map((d) => d.content);
    let embeddings: number[][];

    try {
      const result = await generateEmbedding(collection.embedding_model, contents);
      embeddings = result.embeddings;
    } catch (err: any) {
      throw new AppError(
        `Failed to generate embeddings: ${err.message}`,
        502,
        ERROR_CODES.VECTOR_EMBEDDING_ERROR,
      );
    }

    if (embeddings.length !== documents.length) {
      throw new AppError(
        `Embedding count mismatch: expected ${documents.length}, got ${embeddings.length}`,
        500,
        ERROR_CODES.VECTOR_EMBEDDING_ERROR,
      );
    }

    // Validate dimensions
    for (const emb of embeddings) {
      if (emb.length !== collection.dimensions) {
        throw new AppError(
          `Embedding dimensions mismatch: collection expects ${collection.dimensions}, got ${emb.length}`,
          400,
          ERROR_CODES.VECTOR_DIMENSION_MISMATCH,
        );
      }
    }

    // Upsert documents with embeddings
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const results: any[] = [];
      for (let i = 0; i < documents.length; i++) {
        const doc = documents[i];
        const vectorStr = `[${embeddings[i].join(',')}]`;

        if (doc.id) {
          // Upsert by ID
          const res = await client.query(
            `INSERT INTO ai.documents (id, collection_id, content, embedding, metadata)
             VALUES ($1, $2, $3, $4::vector, $5)
             ON CONFLICT (id) DO UPDATE SET
               content = EXCLUDED.content,
               embedding = EXCLUDED.embedding,
               metadata = EXCLUDED.metadata,
               updated_at = now()
             RETURNING id, collection_id, content, metadata, created_at, updated_at`,
            [doc.id, collectionId, doc.content, vectorStr, JSON.stringify(doc.metadata ?? {})],
          );
          results.push(res.rows[0]);
        } else {
          // Insert new
          const res = await client.query(
            `INSERT INTO ai.documents (collection_id, content, embedding, metadata)
             VALUES ($1, $2, $3::vector, $4)
             RETURNING id, collection_id, content, metadata, created_at, updated_at`,
            [collectionId, doc.content, vectorStr, JSON.stringify(doc.metadata ?? {})],
          );
          results.push(res.rows[0]);
        }
      }

      await client.query('COMMIT');
      return results;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async deleteDocuments(collectionId: string, documentIds: string[]) {
    await this.getCollection(collectionId);

    if (documentIds.length === 0) {
      throw new AppError('No document IDs provided', 400, ERROR_CODES.INVALID_INPUT);
    }

    const placeholders = documentIds.map((_, i) => `$${i + 2}`).join(', ');
    const result = await pool.query(
      `DELETE FROM ai.documents WHERE collection_id = $1 AND id IN (${placeholders}) RETURNING id`,
      [collectionId, ...documentIds],
    );
    return result.rows;
  }

  // ── Search ─────────────────────────────────────────

  async search(options: {
    collection_id: string;
    query: string;
    limit?: number;
    filter?: Record<string, unknown>;
    include_content?: boolean;
    include_vectors?: boolean;
  }) {
    const collection = await this.getCollection(options.collection_id);

    // Generate embedding for the query
    let queryEmbedding: number[];
    try {
      const result = await generateEmbedding(collection.embedding_model, options.query);
      queryEmbedding = result.embeddings[0];
    } catch (err: any) {
      throw new AppError(
        `Failed to generate query embedding: ${err.message}`,
        502,
        ERROR_CODES.VECTOR_EMBEDDING_ERROR,
      );
    }

    if (queryEmbedding.length !== collection.dimensions) {
      throw new AppError(
        `Query embedding dimensions mismatch: expected ${collection.dimensions}, got ${queryEmbedding.length}`,
        400,
        ERROR_CODES.VECTOR_DIMENSION_MISMATCH,
      );
    }

    return this.searchByVector({
      collection_id: options.collection_id,
      vector: queryEmbedding,
      limit: options.limit,
      filter: options.filter,
      include_content: options.include_content,
      include_vectors: options.include_vectors,
      _collection: collection,
    });
  }

  async searchByVector(options: {
    collection_id: string;
    vector: number[];
    limit?: number;
    filter?: Record<string, unknown>;
    include_content?: boolean;
    include_vectors?: boolean;
    _collection?: any;
  }) {
    const collection = options._collection ?? await this.getCollection(options.collection_id);
    const metric = collection.distance_metric as DistanceMetric;
    const operator = DISTANCE_OPERATORS[metric];
    const limit = Math.min(options.limit ?? 10, 100);
    const vectorStr = `[${options.vector.join(',')}]`;

    // Build SELECT columns
    const selectCols = ['id', 'collection_id', 'metadata', 'created_at'];
    if (options.include_content !== false) selectCols.push('content');
    if (options.include_vectors) selectCols.push('embedding');
    const selectStr = selectCols.map((c) => `"${c}"`).join(', ');

    // Build metadata filter
    let filterClause = '';
    const params: unknown[] = [vectorStr, options.collection_id, limit];
    let paramIdx = 4;

    if (options.filter && Object.keys(options.filter).length > 0) {
      const conditions: string[] = [];
      for (const [key, value] of Object.entries(options.filter)) {
        conditions.push(`metadata->>$${paramIdx} = $${paramIdx + 1}`);
        params.push(key, String(value));
        paramIdx += 2;
      }
      filterClause = `AND ${conditions.join(' AND ')}`;
    }

    const query = `
      SELECT ${selectStr},
             (embedding ${operator} $1::vector) AS distance
      FROM ai.documents
      WHERE collection_id = $2
        ${filterClause}
      ORDER BY embedding ${operator} $1::vector
      LIMIT $3
    `;

    const result = await pool.query(query, params);

    return {
      results: result.rows.map((row: any) => ({
        ...row,
        distance: parseFloat(row.distance),
      })),
      collection: {
        id: collection.id,
        name: collection.name,
        distance_metric: metric,
      },
    };
  }
}
