import { z } from 'zod';
import { columnDefinitionSchema, tableNameSchema } from './database.schema.js';

// ── Table Management ──

export const createTableRequestSchema = z.object({
  name: tableNameSchema,
  columns: z.array(columnDefinitionSchema).min(1),
  enable_rls: z.boolean().default(false),
});

export const alterTableRequestSchema = z.object({
  add_columns: z.array(columnDefinitionSchema).optional(),
  drop_columns: z.array(z.string()).optional(),
  rename_columns: z.array(z.object({
    from: z.string(),
    to: z.string().regex(/^[a-z_][a-z0-9_]*$/),
  })).optional(),
  rename_table: tableNameSchema.optional(),
});

// ── Record CRUD ──

export const insertRecordsRequestSchema = z.object({
  records: z.array(z.record(z.string(), z.unknown())).min(1),
  returning: z.array(z.string()).optional(),
  on_conflict: z.object({
    columns: z.array(z.string()).min(1),
    action: z.enum(['ignore', 'update']),
    update_columns: z.array(z.string()).optional(),
  }).optional(),
});

export const updateRecordsRequestSchema = z.object({
  data: z.record(z.string(), z.unknown()),
  returning: z.array(z.string()).optional(),
});

export const deleteRecordsRequestSchema = z.object({
  returning: z.array(z.string()).optional(),
});

// ── RPC ──

export const rpcRequestSchema = z.object({
  params: z.record(z.string(), z.unknown()).default({}),
});

// ── Raw SQL ──

export const rawSqlRequestSchema = z.object({
  query: z.string().min(1).max(50000),
  params: z.array(z.unknown()).optional(),
});

// ── Bulk Upsert ──

export const bulkUpsertRequestSchema = z.object({
  records: z.array(z.record(z.string(), z.unknown())).min(1),
  conflict_columns: z.array(z.string()).min(1),
  update_columns: z.array(z.string()).optional(),
});

// Types
export type CreateTableRequest = z.infer<typeof createTableRequestSchema>;
export type AlterTableRequest = z.infer<typeof alterTableRequestSchema>;
export type InsertRecordsRequest = z.infer<typeof insertRecordsRequestSchema>;
export type UpdateRecordsRequest = z.infer<typeof updateRecordsRequestSchema>;
export type DeleteRecordsRequest = z.infer<typeof deleteRecordsRequestSchema>;
export type RpcRequest = z.infer<typeof rpcRequestSchema>;
export type RawSqlRequest = z.infer<typeof rawSqlRequestSchema>;
export type BulkUpsertRequest = z.infer<typeof bulkUpsertRequestSchema>;
