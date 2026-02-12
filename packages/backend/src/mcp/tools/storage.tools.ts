import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { withUsageTracking, toolResult } from '../middleware.js';
import { StorageService } from '../../modules/storage/storage.service.js';

export function registerStorageTools(server: McpServer) {
  const storageService = StorageService.getInstance();

  server.tool(
    'storage_list_buckets',
    'List all storage buckets',
    {},
    () => withUsageTracking('storage_list_buckets', async () => {
      const result = await storageService.listBuckets();
      return toolResult(result);
    }),
  );

  server.tool(
    'storage_create_bucket',
    'Create a new storage bucket',
    {
      name: z.string().describe('Bucket name'),
      is_public: z.boolean().optional().describe('Whether the bucket is publicly accessible'),
    },
    (args) => withUsageTracking('storage_create_bucket', async () => {
      const result = await storageService.createBucket(args.name, args.is_public);
      return toolResult(result);
    }),
  );

  server.tool(
    'storage_get_bucket',
    'Get bucket details by ID',
    {
      bucket_id: z.string().describe('Bucket UUID'),
    },
    (args) => withUsageTracking('storage_get_bucket', async () => {
      const result = await storageService.getBucket(args.bucket_id);
      return toolResult(result);
    }),
  );

  server.tool(
    'storage_update_bucket',
    'Update bucket settings',
    {
      bucket_id: z.string().describe('Bucket UUID'),
      is_public: z.boolean().optional().describe('Set public access'),
    },
    (args) => withUsageTracking('storage_update_bucket', async () => {
      const result = await storageService.updateBucket(args.bucket_id, { is_public: args.is_public });
      return toolResult(result);
    }),
  );

  server.tool(
    'storage_delete_bucket',
    'Delete a bucket and all its objects',
    {
      bucket_id: z.string().describe('Bucket UUID'),
    },
    (args) => withUsageTracking('storage_delete_bucket', async () => {
      await storageService.deleteBucket(args.bucket_id);
      return toolResult({ success: true });
    }),
  );

  server.tool(
    'storage_list_objects',
    'List objects in a bucket',
    {
      bucket_name: z.string().describe('Bucket name'),
      prefix: z.string().optional().describe('Key prefix filter'),
      limit: z.number().optional().describe('Max results'),
      offset: z.number().optional().describe('Offset for pagination'),
    },
    (args) => withUsageTracking('storage_list_objects', async () => {
      const result = await storageService.listObjects(args.bucket_name, {
        prefix: args.prefix,
        limit: args.limit,
        offset: args.offset,
      });
      return toolResult(result);
    }),
  );

  server.tool(
    'storage_upload_object',
    'Upload a file to storage. Content must be base64-encoded.',
    {
      bucket_name: z.string().describe('Bucket name'),
      key: z.string().describe('Object key (file path)'),
      content_base64: z.string().describe('File content as base64-encoded string'),
      content_type: z.string().describe('MIME type (e.g. "image/png", "application/json")'),
    },
    (args) => withUsageTracking('storage_upload_object', async () => {
      const buffer = Buffer.from(args.content_base64, 'base64');
      const result = await storageService.uploadObject(
        args.bucket_name,
        args.key,
        buffer,
        args.content_type,
      );
      return toolResult(result);
    }),
  );

  server.tool(
    'storage_download_object',
    'Download a file from storage. Returns base64-encoded content for files < 5MB, or a signed URL for larger files.',
    {
      bucket_name: z.string().describe('Bucket name'),
      key: z.string().describe('Object key (file path)'),
    },
    (args) => withUsageTracking('storage_download_object', async () => {
      const { body, contentType, size, object } = await storageService.downloadObject(
        args.bucket_name,
        args.key,
      );

      // For large files, return a signed URL instead
      if (size > 5 * 1024 * 1024) {
        const url = await storageService.getSignedDownloadUrl(args.bucket_name, args.key, 3600);
        return toolResult({
          message: 'File too large for inline transfer. Use the signed URL to download.',
          signed_url: url,
          size,
          content_type: contentType,
          object,
        });
      }

      // Read stream to buffer
      const reader = body.getReader();
      const chunks: Uint8Array[] = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
      }
      const buffer = Buffer.concat(chunks);

      return toolResult({
        content_base64: buffer.toString('base64'),
        content_type: contentType,
        size,
        object,
      });
    }),
  );

  server.tool(
    'storage_delete_object',
    'Delete an object from storage',
    {
      bucket_name: z.string().describe('Bucket name'),
      key: z.string().describe('Object key (file path)'),
    },
    (args) => withUsageTracking('storage_delete_object', async () => {
      await storageService.deleteObject(args.bucket_name, args.key);
      return toolResult({ success: true });
    }),
  );

  server.tool(
    'storage_get_signed_upload_url',
    'Get a pre-signed URL for uploading a file directly',
    {
      bucket_name: z.string().describe('Bucket name'),
      key: z.string().describe('Object key (file path)'),
      content_type: z.string().describe('MIME type'),
      expires_in: z.number().optional().describe('URL expiry in seconds (default 3600)'),
    },
    (args) => withUsageTracking('storage_get_signed_upload_url', async () => {
      const url = await storageService.getSignedUploadUrl(
        args.bucket_name,
        args.key,
        args.content_type,
        args.expires_in,
      );
      return toolResult({ signed_url: url });
    }),
  );

  server.tool(
    'storage_get_signed_download_url',
    'Get a pre-signed URL for downloading a file directly',
    {
      bucket_name: z.string().describe('Bucket name'),
      key: z.string().describe('Object key (file path)'),
      expires_in: z.number().optional().describe('URL expiry in seconds (default 3600)'),
    },
    (args) => withUsageTracking('storage_get_signed_download_url', async () => {
      const url = await storageService.getSignedDownloadUrl(
        args.bucket_name,
        args.key,
        args.expires_in,
      );
      return toolResult({ signed_url: url });
    }),
  );

  server.tool(
    'storage_copy_object',
    'Copy an object from one location to another',
    {
      source_bucket: z.string().describe('Source bucket name'),
      source_key: z.string().describe('Source object key'),
      dest_bucket: z.string().describe('Destination bucket name'),
      dest_key: z.string().describe('Destination object key'),
    },
    (args) => withUsageTracking('storage_copy_object', async () => {
      const result = await storageService.copyObject(
        args.source_bucket,
        args.source_key,
        args.dest_bucket,
        args.dest_key,
      );
      return toolResult(result);
    }),
  );
}
