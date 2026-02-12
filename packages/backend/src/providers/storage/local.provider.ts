import { mkdir, unlink, stat, readdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { env } from '../../env.js';

function getBasePath(): string {
  return env.LOCAL_STORAGE_PATH ?? './storage';
}

export const localProvider = {
  async upload(key: string, body: Buffer | Uint8Array | ReadableStream, _contentType: string): Promise<{ etag: string | null }> {
    const filePath = join(getBasePath(), key);
    await mkdir(dirname(filePath), { recursive: true });

    let data: Uint8Array;
    if (body instanceof ReadableStream) {
      const chunks: Uint8Array[] = [];
      const reader = body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
      }
      const totalLength = chunks.reduce((acc, chunk) => acc + chunk.length, 0);
      data = new Uint8Array(totalLength);
      let offset = 0;
      for (const chunk of chunks) {
        data.set(chunk, offset);
        offset += chunk.length;
      }
    } else {
      data = body instanceof Buffer ? new Uint8Array(body) : body;
    }

    await Bun.write(filePath, data);

    // Generate simple etag from content hash
    const hasher = new Bun.CryptoHasher('md5');
    hasher.update(data);
    const etag = `"${hasher.digest('hex')}"`;

    return { etag };
  },

  async download(key: string): Promise<{ body: ReadableStream; contentType: string; size: number }> {
    const filePath = join(getBasePath(), key);
    const file = Bun.file(filePath);

    if (!(await file.exists())) {
      throw new Error(`File not found: ${key}`);
    }

    return {
      body: file.stream(),
      contentType: file.type,
      size: file.size,
    };
  },

  async delete(key: string): Promise<void> {
    const filePath = join(getBasePath(), key);
    await unlink(filePath).catch(() => {});
  },

  async head(key: string): Promise<{ contentType: string; size: number; etag: string | null } | null> {
    const filePath = join(getBasePath(), key);
    try {
      const file = Bun.file(filePath);
      if (!(await file.exists())) return null;
      return {
        contentType: file.type,
        size: file.size,
        etag: null,
      };
    } catch {
      return null;
    }
  },

  async list(prefix: string, limit: number = 100): Promise<Array<{ key: string; size: number; lastModified: Date | null }>> {
    const basePath = join(getBasePath(), prefix);
    const results: Array<{ key: string; size: number; lastModified: Date | null }> = [];

    try {
      const entries = await readdir(basePath, { withFileTypes: true, recursive: true });
      for (const entry of entries) {
        if (!entry.isFile() || results.length >= limit) continue;
        const fullPath = join(entry.parentPath ?? basePath, entry.name);
        const relativePath = fullPath.replace(getBasePath() + '/', '').replace(getBasePath() + '\\', '');
        const info = await stat(fullPath).catch(() => null);
        results.push({
          key: relativePath,
          size: info?.size ?? 0,
          lastModified: info?.mtime ?? null,
        });
      }
    } catch {
      // Directory doesn't exist
    }

    return results;
  },

  async copy(sourceKey: string, destKey: string): Promise<void> {
    const sourcePath = join(getBasePath(), sourceKey);
    const destPath = join(getBasePath(), destKey);
    await mkdir(dirname(destPath), { recursive: true });
    const sourceFile = Bun.file(sourcePath);
    await Bun.write(destPath, sourceFile);
  },

  async getSignedUploadUrl(_key: string, _contentType: string, _expiresIn?: number): Promise<string> {
    throw new Error('Signed URLs are not supported with local storage');
  },

  async getSignedDownloadUrl(_key: string, _expiresIn?: number): Promise<string> {
    throw new Error('Signed URLs are not supported with local storage');
  },
};
