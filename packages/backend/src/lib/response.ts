import type { Context } from 'hono';
import type { ApiResponse, PaginatedResponse } from '@syntra/shared';

export function successResponse<T>(c: Context, data: T, statusCode: number = 200) {
  return c.json(
    {
      success: true as const,
      statusCode,
      data,
    } satisfies ApiResponse<T>,
    statusCode as any,
  );
}

export function paginatedResponse<T>(
  c: Context,
  data: T,
  pagination: { offset: number; limit: number; total: number },
  statusCode: number = 200,
) {
  return c.json(
    {
      success: true as const,
      statusCode,
      data,
      pagination,
    },
    statusCode as any,
  );
}
