import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { withUsageTracking, toolResult } from '../middleware.js';
import { DatabaseTableService } from '../../modules/database/database-table.service.js';
import { RecordService } from '../../modules/database/record.service.js';
import { DatabaseService } from '../../modules/database/database.service.js';

export function registerDatabaseTools(server: McpServer) {
  const tableService = DatabaseTableService.getInstance();
  const recordService = RecordService.getInstance();
  const dbService = DatabaseService.getInstance();

  // ── Table Management ──

  server.tool(
    'database_list_tables',
    'List all user tables in the public schema with row counts',
    {},
    () => withUsageTracking('database_list_tables', async () => {
      const result = await tableService.listTables();
      return toolResult(result);
    }),
  );

  server.tool(
    'database_get_table_schema',
    'Get the schema (columns, types, constraints) of a table',
    {
      table_name: z.string().describe('Table name'),
    },
    (args) => withUsageTracking('database_get_table_schema', async () => {
      const result = await tableService.getTableSchema(args.table_name);
      return toolResult(result);
    }),
  );

  server.tool(
    'database_create_table',
    'Create a new table with typed columns',
    {
      table_name: z.string().describe('Table name (lowercase, underscores only)'),
      columns: z.array(z.object({
        name: z.string().describe('Column name'),
        type: z.string().describe('PostgreSQL type (text, integer, uuid, boolean, jsonb, timestamptz, etc.)'),
        nullable: z.boolean().optional().describe('Allow NULL (default true)'),
        default_value: z.string().optional().describe('Default value expression'),
        is_primary_key: z.boolean().optional().describe('Is primary key'),
        is_unique: z.boolean().optional().describe('Unique constraint'),
      })).describe('Column definitions'),
      enable_rls: z.boolean().optional().describe('Enable Row Level Security'),
    },
    (args) => withUsageTracking('database_create_table', async () => {
      await tableService.createTable(args.table_name, args.columns as any, args.enable_rls);
      return toolResult({ success: true, table_name: args.table_name });
    }),
  );

  server.tool(
    'database_alter_table',
    'Alter a table: add/drop/rename columns or rename the table',
    {
      table_name: z.string().describe('Table name to alter'),
      add_columns: z.array(z.object({
        name: z.string(),
        type: z.string(),
        nullable: z.boolean().optional(),
        default_value: z.string().optional(),
      })).optional().describe('Columns to add'),
      drop_columns: z.array(z.string()).optional().describe('Column names to drop'),
      rename_columns: z.array(z.object({
        from: z.string(),
        to: z.string(),
      })).optional().describe('Columns to rename'),
      rename_table: z.string().optional().describe('New table name'),
    },
    (args) => withUsageTracking('database_alter_table', async () => {
      await tableService.alterTable(args.table_name, {
        addColumns: args.add_columns as any,
        dropColumns: args.drop_columns,
        renameColumns: args.rename_columns,
        renameTable: args.rename_table,
      });
      return toolResult({ success: true });
    }),
  );

  server.tool(
    'database_drop_table',
    'Drop (delete) a table permanently',
    {
      table_name: z.string().describe('Table name to drop'),
    },
    (args) => withUsageTracking('database_drop_table', async () => {
      await tableService.dropTable(args.table_name);
      return toolResult({ success: true });
    }),
  );

  // ── Records ──

  server.tool(
    'database_select_records',
    'Query records from a table with optional filters, ordering, and pagination. Filters use PostgREST syntax: {column: "operator.value"} e.g. {"age": "gte.18", "status": "eq.active"}',
    {
      table_name: z.string().describe('Table name'),
      columns: z.string().optional().describe('Comma-separated column names (default: *)'),
      filters: z.record(z.string(), z.string()).optional().describe('Filters: {"column": "operator.value"}. Operators: eq, neq, gt, gte, lt, lte, like, ilike, is, in'),
      order: z.string().optional().describe('Order clause, e.g. "created_at.desc"'),
      limit: z.number().optional().describe('Max rows (default 50)'),
      offset: z.number().optional().describe('Offset for pagination'),
    },
    (args) => withUsageTracking('database_select_records', async () => {
      const result = await recordService.select(args.table_name, {
        columns: args.columns,
        filters: args.filters,
        order: args.order,
        limit: args.limit,
        offset: args.offset,
      });
      return toolResult(result);
    }),
  );

  server.tool(
    'database_insert_records',
    'Insert one or more records into a table',
    {
      table_name: z.string().describe('Table name'),
      records: z.array(z.record(z.string(), z.unknown())).describe('Array of record objects to insert'),
      returning: z.array(z.string()).optional().describe('Columns to return'),
    },
    (args) => withUsageTracking('database_insert_records', async () => {
      const result = await recordService.insert(
        args.table_name,
        args.records as Record<string, unknown>[],
        { returning: args.returning },
      );
      return toolResult(result);
    }),
  );

  server.tool(
    'database_update_records',
    'Update records matching filters',
    {
      table_name: z.string().describe('Table name'),
      data: z.record(z.string(), z.unknown()).describe('Fields to update'),
      filters: z.record(z.string(), z.string()).describe('Filters to match records: {"column": "operator.value"}'),
      returning: z.array(z.string()).optional().describe('Columns to return'),
    },
    (args) => withUsageTracking('database_update_records', async () => {
      const result = await recordService.update(
        args.table_name,
        args.data as Record<string, unknown>,
        args.filters,
        args.returning,
      );
      return toolResult(result);
    }),
  );

  server.tool(
    'database_delete_records',
    'Delete records matching filters',
    {
      table_name: z.string().describe('Table name'),
      filters: z.record(z.string(), z.string()).describe('Filters to match records: {"column": "operator.value"}'),
      returning: z.array(z.string()).optional().describe('Columns to return'),
    },
    (args) => withUsageTracking('database_delete_records', async () => {
      const result = await recordService.delete(args.table_name, args.filters, args.returning);
      return toolResult(result);
    }),
  );

  server.tool(
    'database_bulk_upsert',
    'Upsert (insert or update on conflict) multiple records',
    {
      table_name: z.string().describe('Table name'),
      records: z.array(z.record(z.string(), z.unknown())).describe('Array of records to upsert'),
      conflict_columns: z.array(z.string()).describe('Columns to detect conflict on'),
      update_columns: z.array(z.string()).optional().describe('Columns to update on conflict'),
    },
    (args) => withUsageTracking('database_bulk_upsert', async () => {
      const result = await recordService.bulkUpsert(
        args.table_name,
        args.records as Record<string, unknown>[],
        args.conflict_columns,
        args.update_columns,
      );
      return toolResult(result);
    }),
  );

  // ── Raw SQL ──

  server.tool(
    'database_execute_sql',
    'Execute a read-only SQL query (SELECT, WITH, EXPLAIN only)',
    {
      query: z.string().describe('SQL query (SELECT only)'),
      params: z.array(z.unknown()).optional().describe('Query parameters ($1, $2, ...)'),
    },
    (args) => withUsageTracking('database_execute_sql', async () => {
      const result = await dbService.executeRawSqlStrict(args.query, args.params as unknown[]);
      return toolResult(result);
    }),
  );

  server.tool(
    'database_execute_sql_write',
    'Execute any SQL statement (INSERT, UPDATE, DELETE, CREATE, ALTER, etc.)',
    {
      query: z.string().describe('SQL statement'),
      params: z.array(z.unknown()).optional().describe('Query parameters ($1, $2, ...)'),
    },
    (args) => withUsageTracking('database_execute_sql_write', async () => {
      const result = await dbService.executeRawSqlUnrestricted(args.query, args.params as unknown[]);
      return toolResult(result);
    }),
  );

  server.tool(
    'database_execute_rpc',
    'Call a PostgreSQL function via RPC',
    {
      function_name: z.string().describe('Function name (e.g. "my_function" or "schema.function")'),
      params: z.record(z.string(), z.unknown()).optional().describe('Named parameters as key-value pairs'),
    },
    (args) => withUsageTracking('database_execute_rpc', async () => {
      const result = await dbService.executeRpc(args.function_name, (args.params ?? {}) as Record<string, unknown>);
      return toolResult(result);
    }),
  );

  // ── Metadata ──

  server.tool(
    'database_list_functions',
    'List PostgreSQL functions in the public schema',
    {},
    () => withUsageTracking('database_list_functions', async () => {
      const result = await dbService.listFunctions();
      return toolResult(result);
    }),
  );

  server.tool(
    'database_list_indexes',
    'List indexes on public tables',
    {
      table_name: z.string().optional().describe('Filter by table name'),
    },
    (args) => withUsageTracking('database_list_indexes', async () => {
      const result = await dbService.listIndexes(args.table_name);
      return toolResult(result);
    }),
  );

  server.tool(
    'database_list_policies',
    'List Row Level Security policies',
    {
      table_name: z.string().optional().describe('Filter by table name'),
    },
    (args) => withUsageTracking('database_list_policies', async () => {
      const result = await dbService.listPolicies(args.table_name);
      return toolResult(result);
    }),
  );

  server.tool(
    'database_list_triggers',
    'List triggers on public tables',
    {
      table_name: z.string().optional().describe('Filter by table name'),
    },
    (args) => withUsageTracking('database_list_triggers', async () => {
      const result = await dbService.listTriggers(args.table_name);
      return toolResult(result);
    }),
  );
}
