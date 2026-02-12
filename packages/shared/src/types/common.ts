import { z } from 'zod';

// Standard API success response
export const apiResponseSchema = <T extends z.ZodTypeAny>(dataSchema: T) =>
  z.object({
    success: z.literal(true),
    statusCode: z.number(),
    data: dataSchema,
  });

// Standard API error response
export const apiErrorSchema = z.object({
  error: z.string(),
  message: z.string(),
  statusCode: z.number(),
  nextActions: z.string().optional(),
});

// Pagination
export const paginationSchema = z.object({
  offset: z.number(),
  limit: z.number(),
  total: z.number(),
});

export const paginationQuerySchema = z.object({
  limit: z.coerce.number().min(1).max(1000).default(100),
  offset: z.coerce.number().min(0).default(0),
});

// Common field schemas
export const uuidSchema = z.string().uuid();
export const emailSchema = z.string().email().toLowerCase().trim();
export const timestampSchema = z.string().datetime();

// Types
export type ApiResponse<T> = {
  success: true;
  statusCode: number;
  data: T;
};

export type PaginatedResponse<T> = ApiResponse<T> & {
  pagination: {
    offset: number;
    limit: number;
    total: number;
  };
};

export type ApiError = z.infer<typeof apiErrorSchema>;
export type Pagination = z.infer<typeof paginationSchema>;
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;
