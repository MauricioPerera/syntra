import { z } from 'zod';
import { bucketNameSchema } from './storage.schema.js';

export const createBucketRequestSchema = z.object({
  name: bucketNameSchema,
  is_public: z.boolean().default(false),
});

export const updateBucketRequestSchema = z.object({
  is_public: z.boolean().optional(),
});

export type CreateBucketRequest = z.infer<typeof createBucketRequestSchema>;
export type UpdateBucketRequest = z.infer<typeof updateBucketRequestSchema>;
