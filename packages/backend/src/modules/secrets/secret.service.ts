import { db } from '../../db/client.js';
import { encrypt, decrypt } from '../../lib/encryption.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';
import { sql } from 'kysely';

export class SecretService {
  private static instance: SecretService;

  static getInstance(): SecretService {
    if (!SecretService.instance) {
      SecretService.instance = new SecretService();
    }
    return SecretService.instance;
  }

  /**
   * Verify an API key against stored secrets.
   */
  async verifyApiKey(apiKey: string): Promise<boolean> {
    const secrets = await db
      .selectFrom('system.secrets')
      .select(['id', 'value_ciphertext'])
      .where('key', 'like', 'api_key_%')
      .where('is_active', '=', true)
      .execute();

    for (const secret of secrets) {
      try {
        const decrypted = decrypt(secret.value_ciphertext);
        if (decrypted === apiKey) {
          // Update last_used_at
          await db
            .updateTable('system.secrets')
            .set({ last_used_at: new Date() })
            .where('id', '=', secret.id)
            .execute();
          return true;
        }
      } catch {
        continue;
      }
    }
    return false;
  }

  /**
   * Create a new secret.
   */
  async createSecret(key: string, value: string, options?: { isReserved?: boolean; expiresAt?: Date }): Promise<{ id: string }> {
    const existing = await db
      .selectFrom('system.secrets')
      .select('id')
      .where('key', '=', key)
      .where('is_active', '=', true)
      .executeTakeFirst();

    if (existing) {
      throw new AppError(`Secret with key '${key}' already exists`, 409, ERROR_CODES.SECRET_ALREADY_EXISTS);
    }

    const result = await db
      .insertInto('system.secrets')
      .values({
        key,
        value_ciphertext: encrypt(value),
        is_reserved: options?.isReserved ?? false,
        expires_at: options?.expiresAt ?? null,
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    return { id: result.id };
  }

  /**
   * Get a decrypted secret by key.
   */
  async getSecretByKey(key: string): Promise<{ id: string; key: string; value: string } | null> {
    const secret = await db
      .selectFrom('system.secrets')
      .select(['id', 'key', 'value_ciphertext'])
      .where('key', '=', key)
      .where('is_active', '=', true)
      .executeTakeFirst();

    if (!secret) return null;

    // Update last_used_at
    await db
      .updateTable('system.secrets')
      .set({ last_used_at: new Date() })
      .where('id', '=', secret.id)
      .execute();

    return {
      id: secret.id,
      key: secret.key,
      value: decrypt(secret.value_ciphertext),
    };
  }

  /**
   * List secrets (metadata only, no decryption).
   */
  async listSecrets(): Promise<Array<{ id: string; key: string; is_reserved: boolean; is_active: boolean; created_at: Date }>> {
    return db
      .selectFrom('system.secrets')
      .select(['id', 'key', 'is_reserved', 'is_active', 'created_at'])
      .where('is_active', '=', true)
      .orderBy('created_at', 'desc')
      .execute();
  }

  /**
   * Delete a secret by ID.
   */
  async deleteSecret(id: string): Promise<void> {
    const secret = await db
      .selectFrom('system.secrets')
      .select(['is_reserved'])
      .where('id', '=', id)
      .executeTakeFirst();

    if (!secret) {
      throw new AppError('Secret not found', 404, ERROR_CODES.SECRET_NOT_FOUND);
    }

    if (secret.is_reserved) {
      throw new AppError('Cannot delete reserved secret', 403, ERROR_CODES.SECRET_RESERVED);
    }

    await db
      .updateTable('system.secrets')
      .set({ is_active: false })
      .where('id', '=', id)
      .execute();
  }

  /**
   * Rotate API key with optional grace period for old key.
   */
  async rotateApiKey(gracePeriodMs: number = 0): Promise<string> {
    const newKey = `ik_${crypto.randomUUID().replace(/-/g, '')}`;

    // Deactivate old API keys (or schedule deactivation)
    if (gracePeriodMs > 0) {
      const expiresAt = new Date(Date.now() + gracePeriodMs);
      await db
        .updateTable('system.secrets')
        .set({ expires_at: expiresAt })
        .where('key', 'like', 'api_key_%')
        .where('is_active', '=', true)
        .execute();
    } else {
      await db
        .updateTable('system.secrets')
        .set({ is_active: false })
        .where('key', 'like', 'api_key_%')
        .where('is_active', '=', true)
        .execute();
    }

    // Create new key
    await this.createSecret(`api_key_${Date.now()}`, newKey, { isReserved: true });

    return newKey;
  }

  /**
   * Generate initial API key if none exists.
   */
  async ensureApiKey(): Promise<string> {
    const existing = await db
      .selectFrom('system.secrets')
      .select('value_ciphertext')
      .where('key', 'like', 'api_key_%')
      .where('is_active', '=', true)
      .executeTakeFirst();

    if (existing) {
      return decrypt(existing.value_ciphertext);
    }

    const apiKey = `ik_${crypto.randomUUID().replace(/-/g, '')}`;
    await this.createSecret(`api_key_${Date.now()}`, apiKey, { isReserved: true });
    return apiKey;
  }
}
