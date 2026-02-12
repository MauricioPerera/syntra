import { env } from '../env.js';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;
const AUTH_TAG_LENGTH = 16;

/**
 * Derive a 32-byte key from the configured secret using SHA-256.
 */
function deriveKey(): Buffer {
  const key = env.ENCRYPTION_KEY ?? env.JWT_SECRET;
  const hasher = new Bun.CryptoHasher('sha256');
  hasher.update(key);
  return Buffer.from(hasher.digest());
}

/**
 * Encrypt a plaintext string using AES-256-GCM.
 * Returns format: iv:authTag:ciphertext (hex encoded).
 */
export function encrypt(plaintext: string): string {
  const key = deriveKey();
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));

  // Use Node.js crypto (available in Bun)
  const { createCipheriv } = require('crypto');
  const cipher = createCipheriv(ALGORITHM, key, iv);

  let encrypted = cipher.update(plaintext, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');

  return `${Buffer.from(iv).toString('hex')}:${authTag}:${encrypted}`;
}

/**
 * Decrypt a ciphertext string (iv:authTag:ciphertext format).
 */
export function decrypt(ciphertext: string): string {
  const key = deriveKey();
  const parts = ciphertext.split(':');

  if (parts.length !== 3) {
    throw new Error('Invalid ciphertext format');
  }

  const [ivHex, authTagHex, encryptedHex] = parts;
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');

  const { createDecipheriv } = require('crypto');
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
  decrypted += decipher.final('utf8');

  return decrypted;
}
