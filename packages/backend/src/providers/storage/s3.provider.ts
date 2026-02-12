import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  CopyObjectCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../../env.js';

let _client: S3Client | null = null;

function getClient(): S3Client {
  if (!_client) {
    _client = new S3Client({
      region: env.S3_REGION ?? 'us-east-1',
      endpoint: env.S3_ENDPOINT ?? undefined,
      forcePathStyle: !!env.S3_ENDPOINT, // for MinIO/R2/etc
      credentials: env.S3_ACCESS_KEY && env.S3_SECRET_KEY
        ? { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY }
        : undefined,
    });
  }
  return _client;
}

function getBucket(): string {
  return env.S3_BUCKET ?? 'syntra';
}

export const s3Provider = {
  async upload(key: string, body: Buffer | Uint8Array | ReadableStream, contentType: string): Promise<{ etag: string | null }> {
    const res = await getClient().send(new PutObjectCommand({
      Bucket: getBucket(),
      Key: key,
      Body: body as any,
      ContentType: contentType,
    }));
    return { etag: res.ETag ?? null };
  },

  async download(key: string): Promise<{ body: ReadableStream; contentType: string; size: number }> {
    const res = await getClient().send(new GetObjectCommand({
      Bucket: getBucket(),
      Key: key,
    }));

    return {
      body: res.Body!.transformToWebStream(),
      contentType: res.ContentType ?? 'application/octet-stream',
      size: res.ContentLength ?? 0,
    };
  },

  async delete(key: string): Promise<void> {
    await getClient().send(new DeleteObjectCommand({
      Bucket: getBucket(),
      Key: key,
    }));
  },

  async head(key: string): Promise<{ contentType: string; size: number; etag: string | null } | null> {
    try {
      const res = await getClient().send(new HeadObjectCommand({
        Bucket: getBucket(),
        Key: key,
      }));
      return {
        contentType: res.ContentType ?? 'application/octet-stream',
        size: res.ContentLength ?? 0,
        etag: res.ETag ?? null,
      };
    } catch (err: any) {
      if (err.name === 'NotFound' || err.$metadata?.httpStatusCode === 404) return null;
      throw err;
    }
  },

  async list(prefix: string, limit: number = 100): Promise<Array<{ key: string; size: number; lastModified: Date | null }>> {
    const res = await getClient().send(new ListObjectsV2Command({
      Bucket: getBucket(),
      Prefix: prefix,
      MaxKeys: limit,
    }));

    return (res.Contents ?? []).map((obj) => ({
      key: obj.Key!,
      size: obj.Size ?? 0,
      lastModified: obj.LastModified ?? null,
    }));
  },

  async copy(sourceKey: string, destKey: string): Promise<void> {
    await getClient().send(new CopyObjectCommand({
      Bucket: getBucket(),
      CopySource: `${getBucket()}/${sourceKey}`,
      Key: destKey,
    }));
  },

  async getSignedUploadUrl(key: string, contentType: string, expiresIn: number = 3600): Promise<string> {
    return getSignedUrl(getClient(), new PutObjectCommand({
      Bucket: getBucket(),
      Key: key,
      ContentType: contentType,
    }), { expiresIn });
  },

  async getSignedDownloadUrl(key: string, expiresIn: number = 3600): Promise<string> {
    return getSignedUrl(getClient(), new GetObjectCommand({
      Bucket: getBucket(),
      Key: key,
    }), { expiresIn });
  },
};
