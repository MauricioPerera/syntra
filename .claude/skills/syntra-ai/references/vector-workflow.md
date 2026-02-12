# Vector Search / RAG Workflow

## Complete RAG pipeline

### Step 1: Create an embedding config

```json
ai_create_config {
  "input_modality": "text",
  "output_modality": "embedding",
  "provider": "openrouter",
  "model_id": "openai/text-embedding-3-small"
}
```

Save the returned `config_id` — it's used by the collection for auto-embedding.

### Step 2: Create a vector collection

```json
ai_create_collection {
  "name": "knowledge-base",
  "embedding_model": "openai/text-embedding-3-small",
  "dimensions": 1536,
  "distance_metric": "cosine"
}
```

Common dimension sizes:
- `text-embedding-3-small`: 1536
- `text-embedding-3-large`: 3072
- `text-embedding-ada-002`: 1536

### Step 3: Ingest documents

```json
ai_upsert_documents {
  "collection_id": "uuid-of-collection",
  "documents": [
    {
      "content": "Syntra is a self-hosted Backend-as-a-Service...",
      "metadata": { "source": "docs", "section": "intro" }
    },
    {
      "content": "Authentication supports email/password and OAuth...",
      "metadata": { "source": "docs", "section": "auth" }
    }
  ]
}
```

Embeddings are generated automatically — no need to call `ai_generate_embedding` manually.

To update a document, include its `id` in the upsert call.

### Step 4: Search

```json
ai_vector_search {
  "collection_id": "uuid-of-collection",
  "query": "How does authentication work?",
  "limit": 5,
  "include_content": true
}
```

Returns documents ranked by similarity with `score`, `content`, and `metadata`.

### Step 5: Use results in chat (RAG)

Take the search results and inject them as context into a chat completion:

```json
ai_chat_completion {
  "config_id": "uuid-of-chat-config",
  "messages": [
    { "role": "system", "content": "Answer based on the provided context." },
    { "role": "user", "content": "Context:\n- Auth supports email/password and OAuth...\n\nQuestion: How does authentication work?" }
  ]
}
```

## Filtering by metadata

Search supports metadata filters:

```json
{
  "collection_id": "uuid",
  "query": "deployment guide",
  "filter": { "source": "docs", "section": "setup" },
  "limit": 10
}
```

## Updating documents

Re-upsert with the same `id` to update content and re-generate embeddings:

```json
{
  "collection_id": "uuid",
  "documents": [
    { "id": "existing-doc-id", "content": "Updated content here", "metadata": { "version": "2" } }
  ]
}
```

## Deleting documents

```json
ai_delete_documents {
  "collection_id": "uuid",
  "ids": ["doc-id-1", "doc-id-2"]
}
```
