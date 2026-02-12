import { Hono } from 'hono';
import type { AppContext } from '../../app.js';
import { verifyUser, verifyAdmin } from '../../middleware/auth.js';
import { successResponse, paginatedResponse } from '../../lib/response.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';
import { StorageService } from './storage.service.js';

export const storageRoute = new Hono<AppContext>();
const storageService = StorageService.getInstance();

// ═══════════════════════════════════════════
//  Buckets
// ═══════════════════════════════════════════

// GET /api/storage/buckets — List buckets
storageRoute.get('/buckets', verifyAdmin, async (c) => {
  const buckets = await storageService.listBuckets();
  return successResponse(c, buckets);
});

// POST /api/storage/buckets — Create bucket
storageRoute.post('/buckets', verifyAdmin, async (c) => {
  const body = await c.req.json();
  const { name, is_public } = body;

  if (!name) {
    throw new AppError('Bucket name is required', 400, ERROR_CODES.INVALID_INPUT);
  }

  const bucket = await storageService.createBucket(name, is_public);
  return successResponse(c, bucket, 201);
});

// GET /api/storage/buckets/:bucketId — Get bucket
storageRoute.get('/buckets/:bucketId', verifyAdmin, async (c) => {
  const bucketId = c.req.param('bucketId');
  const bucket = await storageService.getBucket(bucketId);
  return successResponse(c, bucket);
});

// PATCH /api/storage/buckets/:bucketId — Update bucket
storageRoute.patch('/buckets/:bucketId', verifyAdmin, async (c) => {
  const bucketId = c.req.param('bucketId');
  const body = await c.req.json();
  const bucket = await storageService.updateBucket(bucketId, body);
  return successResponse(c, bucket);
});

// DELETE /api/storage/buckets/:bucketId — Delete bucket
storageRoute.delete('/buckets/:bucketId', verifyAdmin, async (c) => {
  const bucketId = c.req.param('bucketId');
  await storageService.deleteBucket(bucketId);
  return successResponse(c, { message: 'Bucket deleted' });
});

// ═══════════════════════════════════════════
//  Objects
// ═══════════════════════════════════════════

// GET /api/storage/objects/:bucketName — List objects
storageRoute.get('/objects/:bucketName', verifyUser, async (c) => {
  const bucketName = c.req.param('bucketName');
  const prefix = c.req.query('prefix');
  const limit = Number(c.req.query('limit') ?? 100);
  const offset = Number(c.req.query('offset') ?? 0);

  const { objects, total } = await storageService.listObjects(bucketName, { prefix: prefix ?? undefined, limit, offset });
  return paginatedResponse(c, objects, { limit, offset, total });
});

// POST /api/storage/objects/:bucketName/:key{.+} — Upload object
storageRoute.post('/objects/:bucketName/:key{.+}', verifyUser, async (c) => {
  const bucketName = c.req.param('bucketName');
  const key = c.req.param('key');
  const contentType = c.req.header('Content-Type') ?? 'application/octet-stream';
  const userId = c.get('user')?.id;

  // Handle form data upload or raw body
  let body: Buffer;
  const ct = c.req.header('Content-Type') ?? '';
  if (ct.includes('multipart/form-data')) {
    const formData = await c.req.formData();
    const file = formData.get('file') as File | null;
    if (!file) {
      throw new AppError('File is required in form data', 400, ERROR_CODES.INVALID_INPUT);
    }
    body = Buffer.from(await file.arrayBuffer());
  } else {
    body = Buffer.from(await c.req.arrayBuffer());
  }

  const object = await storageService.uploadObject(bucketName, key, body, contentType, userId);
  return successResponse(c, object, 201);
});

// GET /api/storage/objects/:bucketName/:key{.+} — Download object
storageRoute.get('/objects/:bucketName/:key{.+}', verifyUser, async (c) => {
  const bucketName = c.req.param('bucketName');
  const key = c.req.param('key');

  const { body, contentType, size } = await storageService.downloadObject(bucketName, key);

  return new Response(body, {
    headers: {
      'Content-Type': contentType,
      'Content-Length': String(size),
      'Content-Disposition': `inline; filename="${key.split('/').pop()}"`,
    },
  });
});

// DELETE /api/storage/objects/:bucketName/:key{.+} — Delete object
storageRoute.delete('/objects/:bucketName/:key{.+}', verifyUser, async (c) => {
  const bucketName = c.req.param('bucketName');
  const key = c.req.param('key');

  await storageService.deleteObject(bucketName, key);
  return successResponse(c, { message: 'Object deleted' });
});

// ═══════════════════════════════════════════
//  Signed URLs
// ═══════════════════════════════════════════

// POST /api/storage/signed/upload — Get signed upload URL
storageRoute.post('/signed/upload', verifyUser, async (c) => {
  const body = await c.req.json();
  const { bucket, key, content_type, expires_in } = body;

  if (!bucket || !key || !content_type) {
    throw new AppError('bucket, key, and content_type are required', 400, ERROR_CODES.INVALID_INPUT);
  }

  const url = await storageService.getSignedUploadUrl(bucket, key, content_type, expires_in);
  return successResponse(c, { url });
});

// POST /api/storage/signed/download — Get signed download URL
storageRoute.post('/signed/download', verifyUser, async (c) => {
  const body = await c.req.json();
  const { bucket, key, expires_in } = body;

  if (!bucket || !key) {
    throw new AppError('bucket and key are required', 400, ERROR_CODES.INVALID_INPUT);
  }

  const url = await storageService.getSignedDownloadUrl(bucket, key, expires_in);
  return successResponse(c, { url });
});

// ═══════════════════════════════════════════
//  Copy
// ═══════════════════════════════════════════

// POST /api/storage/copy — Copy object between buckets
storageRoute.post('/copy', verifyUser, async (c) => {
  const body = await c.req.json();
  const { source_bucket, source_key, dest_bucket, dest_key } = body;

  if (!source_bucket || !source_key || !dest_bucket || !dest_key) {
    throw new AppError('source_bucket, source_key, dest_bucket, and dest_key are required', 400, ERROR_CODES.INVALID_INPUT);
  }

  const object = await storageService.copyObject(source_bucket, source_key, dest_bucket, dest_key);
  return successResponse(c, object, 201);
});
