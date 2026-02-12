import { z } from 'zod';

export const bucketNameSchema = z.string()
  .min(1).max(63)
  .regex(/^[a-z0-9][a-z0-9._-]*$/, 'Bucket name must start with alphanumeric and contain only lowercase, numbers, dots, hyphens, underscores');

export const objectKeySchema = z.string().min(1).max(1024);

export const storageProviderSchema = z.enum(['s3', 'local']);

export type StorageProvider = z.infer<typeof storageProviderSchema>;
