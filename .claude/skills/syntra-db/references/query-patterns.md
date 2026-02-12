# Query Patterns

## Select with filters

```json
{
  "table_name": "users",
  "columns": "id,email,name",
  "filters": { "role": "eq.admin", "created_at": "gte.2024-01-01" },
  "order": "created_at.desc",
  "limit": 20,
  "offset": 0
}
```

## Insert with returning

```json
{
  "table_name": "posts",
  "records": [
    { "title": "Hello World", "body": "First post", "author_id": "uuid-here" }
  ],
  "returning": ["id", "created_at"]
}
```

## Update with filters

```json
{
  "table_name": "posts",
  "data": { "published": true },
  "filters": { "author_id": "eq.uuid-here", "published": "eq.false" }
}
```

## Bulk upsert (insert or update on conflict)

```json
{
  "table_name": "settings",
  "records": [
    { "key": "theme", "value": "dark" },
    { "key": "language", "value": "es" }
  ],
  "conflict_columns": ["key"],
  "update_columns": ["value"]
}
```

## Complex queries with raw SQL

```json
{
  "query": "SELECT p.title, u.name as author FROM posts p JOIN users u ON p.author_id = u.id WHERE p.published = $1 ORDER BY p.created_at DESC LIMIT $2",
  "params": [true, 10]
}
```

## Aggregations

```json
{
  "query": "SELECT status, COUNT(*) as count FROM orders GROUP BY status ORDER BY count DESC"
}
```
