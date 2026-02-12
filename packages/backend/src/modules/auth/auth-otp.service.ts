import { db } from '../../db/client.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';

export class AuthOtpService {
  private static instance: AuthOtpService;

  static getInstance(): AuthOtpService {
    if (!AuthOtpService.instance) {
      AuthOtpService.instance = new AuthOtpService();
    }
    return AuthOtpService.instance;
  }

  /**
   * Generate a 6-digit OTP code, hash it, store in DB.
   * Returns the plaintext code (for sending via email).
   */
  async generateCode(email: string, purpose: 'email_verification' | 'password_reset'): Promise<string> {
    // Delete existing OTPs for this email + purpose
    await db
      .deleteFrom('auth.email_otps')
      .where('email', '=', email)
      .where('purpose', '=', purpose)
      .execute();

    // Generate 6-digit code
    const code = String(Math.floor(100000 + Math.random() * 900000));

    // Hash with SHA-256
    const hasher = new Bun.CryptoHasher('sha256');
    hasher.update(code);
    const otpHash = hasher.digest('hex');

    // Store with 15-minute expiry
    await db
      .insertInto('auth.email_otps')
      .values({
        email,
        otp_hash: otpHash,
        purpose,
        expires_at: new Date(Date.now() + 15 * 60 * 1000),
      })
      .execute();

    return code;
  }

  /**
   * Generate a token link (64-char hex), store hash in DB.
   * Returns the plaintext token (for building the link URL).
   */
  async generateToken(email: string, purpose: 'email_verification' | 'password_reset'): Promise<string> {
    // Delete existing
    await db
      .deleteFrom('auth.email_otps')
      .where('email', '=', email)
      .where('purpose', '=', purpose)
      .execute();

    // Generate random token
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    const token = Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');

    // Hash
    const hasher = new Bun.CryptoHasher('sha256');
    hasher.update(token);
    const otpHash = hasher.digest('hex');

    await db
      .insertInto('auth.email_otps')
      .values({
        email,
        otp_hash: otpHash,
        purpose,
        expires_at: new Date(Date.now() + 60 * 60 * 1000), // 1 hour for links
      })
      .execute();

    return token;
  }

  /**
   * Verify a code or token against stored hash.
   */
  async verify(email: string, codeOrToken: string, purpose: 'email_verification' | 'password_reset'): Promise<boolean> {
    const hasher = new Bun.CryptoHasher('sha256');
    hasher.update(codeOrToken);
    const hash = hasher.digest('hex');

    const otp = await db
      .selectFrom('auth.email_otps')
      .select(['id', 'expires_at'])
      .where('email', '=', email)
      .where('purpose', '=', purpose)
      .where('otp_hash', '=', hash)
      .executeTakeFirst();

    if (!otp) {
      throw new AppError('Invalid verification code', 400, ERROR_CODES.AUTH_INVALID_OTP);
    }

    if (new Date(otp.expires_at) < new Date()) {
      // Clean up expired OTP
      await db.deleteFrom('auth.email_otps').where('id', '=', otp.id).execute();
      throw new AppError('Verification code expired', 400, ERROR_CODES.AUTH_OTP_EXPIRED);
    }

    // Delete used OTP
    await db.deleteFrom('auth.email_otps').where('id', '=', otp.id).execute();

    return true;
  }

  /**
   * Mark user email as verified.
   */
  async markEmailVerified(email: string): Promise<void> {
    await db
      .updateTable('auth.users')
      .set({ email_verified: true })
      .where('email', '=', email)
      .execute();
  }

  /**
   * Clean up expired OTPs.
   */
  async cleanupExpired(): Promise<number> {
    const result = await db
      .deleteFrom('auth.email_otps')
      .where('expires_at', '<', new Date())
      .execute();
    return Number(result[0]?.numDeletedRows ?? 0);
  }
}
