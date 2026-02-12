import { z } from 'zod';

// Valid PostgreSQL column types for table creation
export const pgColumnTypeSchema = z.enum([
  'uuid', 'text', 'varchar', 'char',
  'integer', 'bigint', 'smallint', 'serial', 'bigserial',
  'real', 'double precision', 'numeric', 'decimal',
  'boolean',
  'date', 'timestamp', 'timestamptz', 'time', 'timetz', 'interval',
  'json', 'jsonb',
  'bytea',
  'inet', 'cidr', 'macaddr',
  'uuid[]', 'text[]', 'integer[]', 'boolean[]', 'jsonb[]',
]);

export type PgColumnType = z.infer<typeof pgColumnTypeSchema>;

// Column definition for table creation
export const columnDefinitionSchema = z.object({
  name: z.string().min(1).max(63).regex(/^[a-z_][a-z0-9_]*$/, 'Column name must be lowercase with underscores'),
  type: pgColumnTypeSchema,
  nullable: z.boolean().default(true),
  default_value: z.string().optional(),
  is_primary_key: z.boolean().default(false),
  is_unique: z.boolean().default(false),
  references: z.object({
    table: z.string(),
    column: z.string(),
    on_delete: z.enum(['CASCADE', 'SET NULL', 'RESTRICT', 'NO ACTION']).default('NO ACTION'),
  }).optional(),
});

export type ColumnDefinition = z.infer<typeof columnDefinitionSchema>;

// PostgREST-compatible filter operators
export const filterOperatorSchema = z.enum([
  'eq', 'neq', 'gt', 'gte', 'lt', 'lte',
  'like', 'ilike',
  'is', 'in',
  'cs', 'cd', 'ov',
  'not',
]);

export type FilterOperator = z.infer<typeof filterOperatorSchema>;

// Sort direction
export const sortDirectionSchema = z.enum(['asc', 'desc']);

// Table name validation (public schema only, prevents SQL injection)
export const tableNameSchema = z.string()
  .min(1)
  .max(63)
  .regex(/^[a-z_][a-z0-9_]*$/, 'Table name must be lowercase with underscores');

// Types
export type SortDirection = z.infer<typeof sortDirectionSchema>;
