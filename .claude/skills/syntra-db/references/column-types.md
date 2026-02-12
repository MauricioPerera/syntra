# PostgreSQL Column Types

## Common types

| Type | Description | Default value examples |
|---|---|---|
| `uuid` | UUID v4 | `gen_random_uuid()` |
| `text` | Variable-length string | `''` |
| `varchar(n)` | String with max length | — |
| `integer` | 32-bit integer | `0` |
| `bigint` | 64-bit integer | `0` |
| `serial` | Auto-increment integer | (auto) |
| `boolean` | true/false | `false`, `true` |
| `jsonb` | Binary JSON | `'{}'::jsonb` |
| `timestamptz` | Timestamp with timezone | `now()` |
| `date` | Date only | `current_date` |
| `numeric(p,s)` | Exact decimal | `0` |
| `real` / `double precision` | Floating point | `0` |
| `text[]` | Text array | `'{}'::text[]` |

## Recommended primary key pattern

```json
{ "name": "id", "type": "uuid", "is_primary_key": true, "default_value": "gen_random_uuid()" }
```

## Timestamps pattern

```json
{ "name": "created_at", "type": "timestamptz", "default_value": "now()", "nullable": false },
{ "name": "updated_at", "type": "timestamptz", "default_value": "now()", "nullable": false }
```

Note: Syntra auto-creates an `updated_at` trigger for tables that have this column.

## Constraints

- `is_primary_key: true` — primary key
- `is_unique: true` — unique constraint
- `nullable: false` — NOT NULL
- `default_value: "expression"` — default (SQL expression as string)
