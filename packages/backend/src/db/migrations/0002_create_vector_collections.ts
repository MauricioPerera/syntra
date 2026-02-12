import { type Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  // Ensure pgvector extension is available
  await sql`CREATE EXTENSION IF NOT EXISTS "vector"`.execute(db);

  // ── Collections: logical groupings for vector documents ──
  await sql`
    CREATE TABLE IF NOT EXISTS ai.collections (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name TEXT UNIQUE NOT NULL,
      embedding_model TEXT NOT NULL,
      dimensions INTEGER NOT NULL,
      distance_metric TEXT NOT NULL DEFAULT 'cosine',
      metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `.execute(db);

  // ── Documents: content + embedding vectors ──
  await sql`
    CREATE TABLE IF NOT EXISTS ai.documents (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      collection_id UUID NOT NULL REFERENCES ai.collections(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      embedding vector,
      metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `.execute(db);

  // ── Indexes ──
  await sql`CREATE INDEX IF NOT EXISTS idx_ai_documents_collection ON ai.documents(collection_id)`.execute(db);
  await sql`CREATE INDEX IF NOT EXISTS idx_ai_collections_name ON ai.collections(name)`.execute(db);

  // ── Updated_at triggers ──
  await sql`
    DROP TRIGGER IF EXISTS update_ai_collections_updated_at ON ai.collections;
    CREATE TRIGGER update_ai_collections_updated_at
    BEFORE UPDATE ON ai.collections
    FOR EACH ROW
    EXECUTE FUNCTION system.update_updated_at()
  `.execute(db);

  await sql`
    DROP TRIGGER IF EXISTS update_ai_documents_updated_at ON ai.documents;
    CREATE TRIGGER update_ai_documents_updated_at
    BEFORE UPDATE ON ai.documents
    FOR EACH ROW
    EXECUTE FUNCTION system.update_updated_at()
  `.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`DROP TABLE IF EXISTS ai.documents CASCADE`.execute(db);
  await sql`DROP TABLE IF EXISTS ai.collections CASCADE`.execute(db);
}
