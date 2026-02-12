import { db } from '../../db/client.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';
import { env } from '../../env.js';
import { s3Provider } from '../../providers/storage/s3.provider.js';
import { localProvider } from '../../providers/storage/local.provider.js';

type StorageBackend = typeof s3Provider | typeof localProvider;

export class StorageService {
  private static instance: StorageService;

  static getInstance(): StorageService {
    if (!StorageService.instance) {
      StorageService.instance = new StorageService();
    }
    return StorageService.instance;
  }

  private getBackend(): StorageBackend {
    return env.STORAGE_PROVIDER === 's3' ? s3Provider : localProvider;
  }

  private objectKey(bucketName: string, key: string): string {
    return `${bucketName}/${key}`;
  }

  // ── Bucket Operations ──

  async createBucket(name: string, isPublic: boolean = false) {
    const existing = await db
      .selectFrom('storage.buckets')
      .select('id')
      .where('name', '=', name)
      .executeTakeFirst();

    if (existing) {
      throw new AppError(`Bucket '${name}' already exists`, 409, ERROR_CODES.STORAGE_BUCKET_ALREADY_EXISTS);
    }

    return db
      .insertInto('storage.buckets')
      .values({ name, is_public: isPublic })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async listBuckets() {
    return db
      .selectFrom('storage.buckets')
      .selectAll()
      .orderBy('created_at', 'desc')
      .execute();
  }

  async getBucket(bucketId: string) {
    const bucket = await db
      .selectFrom('storage.buckets')
      .selectAll()
      .where('id', '=', bucketId)
      .executeTakeFirst();

    if (!bucket) {
      throw new AppError('Bucket not found', 404, ERROR_CODES.STORAGE_BUCKET_NOT_FOUND);
    }
    return bucket;
  }

  async getBucketByName(name: string) {
    const bucket = await db
      .selectFrom('storage.buckets')
      .selectAll()
      .where('name', '=', name)
      .executeTakeFirst();

    if (!bucket) {
      throw new AppError(`Bucket '${name}' not found`, 404, ERROR_CODES.STORAGE_BUCKET_NOT_FOUND);
    }
    return bucket;
  }

  async updateBucket(bucketId: string, data: { is_public?: boolean }) {
    return db
      .updateTable('storage.buckets')
      .set(data)
      .where('id', '=', bucketId)
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async deleteBucket(bucketId: string) {
    // Check for objects
    const objectCount = await db
      .selectFrom('storage.objects')
      .select(db.fn.count('id').as('count'))
      .where('bucket_id', '=', bucketId)
      .executeTakeFirst();

    if (objectCount && Number(objectCount.count) > 0) {
      throw new AppError('Bucket is not empty. Delete all objects first.', 400, ERROR_CODES.INVALID_INPUT);
    }

    await db.deleteFrom('storage.buckets').where('id', '=', bucketId).execute();
  }

  // ── Object Operations ──

  async uploadObject(
    bucketName: string,
    key: string,
    body: Buffer | Uint8Array | ReadableStream,
    contentType: string,
    uploadedBy?: string,
  ) {
    const bucket = await this.getBucketByName(bucketName);
    const storageKey = this.objectKey(bucketName, key);

    // Check if object already exists
    const existing = await db
      .selectFrom('storage.objects')
      .select('id')
      .where('bucket_id', '=', bucket.id)
      .where('key', '=', key)
      .executeTakeFirst();

    if (existing) {
      throw new AppError(`Object '${key}' already exists in bucket '${bucketName}'`, 409, ERROR_CODES.STORAGE_OBJECT_ALREADY_EXISTS);
    }

    // Upload to backend
    const backend = this.getBackend();
    const { etag } = await backend.upload(storageKey, body, contentType);

    // Get size
    let size = 0;
    if (body instanceof Buffer || body instanceof Uint8Array) {
      size = body.length;
    } else {
      const info = await backend.head(storageKey);
      size = info?.size ?? 0;
    }

    // Create DB record
    return db
      .insertInto('storage.objects')
      .values({
        bucket_id: bucket.id,
        key,
        size,
        mime_type: contentType,
        uploaded_by: uploadedBy ?? null,
        etag: etag ?? null,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async downloadObject(bucketName: string, key: string) {
    const bucket = await this.getBucketByName(bucketName);
    const storageKey = this.objectKey(bucketName, key);

    const obj = await db
      .selectFrom('storage.objects')
      .selectAll()
      .where('bucket_id', '=', bucket.id)
      .where('key', '=', key)
      .executeTakeFirst();

    if (!obj) {
      throw new AppError(`Object '${key}' not found`, 404, ERROR_CODES.STORAGE_OBJECT_NOT_FOUND);
    }

    const backend = this.getBackend();
    const { body, contentType, size } = await backend.download(storageKey);

    return { body, contentType, size, object: obj };
  }

  async deleteObject(bucketName: string, key: string) {
    const bucket = await this.getBucketByName(bucketName);
    const storageKey = this.objectKey(bucketName, key);

    const obj = await db
      .selectFrom('storage.objects')
      .select('id')
      .where('bucket_id', '=', bucket.id)
      .where('key', '=', key)
      .executeTakeFirst();

    if (!obj) {
      throw new AppError(`Object '${key}' not found`, 404, ERROR_CODES.STORAGE_OBJECT_NOT_FOUND);
    }

    const backend = this.getBackend();
    await backend.delete(storageKey);
    await db.deleteFrom('storage.objects').where('id', '=', obj.id).execute();
  }

  async listObjects(bucketName: string, options: { prefix?: string; limit?: number; offset?: number } = {}) {
    const bucket = await this.getBucketByName(bucketName);
    const limit = Math.min(options.limit ?? 100, 1000);
    const offset = options.offset ?? 0;

    let query = db
      .selectFrom('storage.objects')
      .selectAll()
      .where('bucket_id', '=', bucket.id);

    if (options.prefix) {
      query = query.where('key', 'like', `${options.prefix}%`);
    }

    const [objects, countResult] = await Promise.all([
      query.orderBy('key', 'asc').limit(limit).offset(offset).execute(),
      db.selectFrom('storage.objects')
        .select(db.fn.count('id').as('count'))
        .where('bucket_id', '=', bucket.id)
        .executeTakeFirst(),
    ]);

    return { objects, total: Number(countResult?.count ?? 0) };
  }

  async getSignedUploadUrl(bucketName: string, key: string, contentType: string, expiresIn?: number) {
    await this.getBucketByName(bucketName); // Ensure bucket exists
    const storageKey = this.objectKey(bucketName, key);
    const backend = this.getBackend();
    return backend.getSignedUploadUrl(storageKey, contentType, expiresIn);
  }

  async getSignedDownloadUrl(bucketName: string, key: string, expiresIn?: number) {
    await this.getBucketByName(bucketName); // Ensure bucket exists
    const storageKey = this.objectKey(bucketName, key);
    const backend = this.getBackend();
    return backend.getSignedDownloadUrl(storageKey, expiresIn);
  }

  async copyObject(sourceBucket: string, sourceKey: string, destBucket: string, destKey: string) {
    const srcBucket = await this.getBucketByName(sourceBucket);
    const dstBucket = await this.getBucketByName(destBucket);

    const srcObj = await db
      .selectFrom('storage.objects')
      .selectAll()
      .where('bucket_id', '=', srcBucket.id)
      .where('key', '=', sourceKey)
      .executeTakeFirst();

    if (!srcObj) {
      throw new AppError(`Source object '${sourceKey}' not found`, 404, ERROR_CODES.STORAGE_OBJECT_NOT_FOUND);
    }

    const srcStorageKey = this.objectKey(sourceBucket, sourceKey);
    const dstStorageKey = this.objectKey(destBucket, destKey);

    const backend = this.getBackend();
    await backend.copy(srcStorageKey, dstStorageKey);

    return db
      .insertInto('storage.objects')
      .values({
        bucket_id: dstBucket.id,
        key: destKey,
        size: srcObj.size,
        mime_type: srcObj.mime_type,
        uploaded_by: srcObj.uploaded_by,
        etag: srcObj.etag,
      })
      .returningAll()
      .executeTakeFirstOrThrow();
  }
}
