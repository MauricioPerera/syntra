import { db } from '../../db/client.js';
import { sql } from 'kysely';
import { hashPassword, verifyPassword } from '../../lib/password.js';
import { signAccessToken, signRefreshToken } from '../../lib/token.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';
import { AuthConfigService } from './auth-config.service.js';

export class AuthService {
  private static instance: AuthService;

  static getInstance(): AuthService {
    if (!AuthService.instance) {
      AuthService.instance = new AuthService();
    }
    return AuthService.instance;
  }

  /**
   * Register a new user with email/password.
   */
  async register(email: string, password: string, name?: string) {
    // Check if user exists
    const existing = await db
      .selectFrom('auth.users')
      .select('id')
      .where('email', '=', email)
      .executeTakeFirst();

    if (existing) {
      throw new AppError('User already exists', 409, ERROR_CODES.AUTH_USER_ALREADY_EXISTS);
    }

    // Validate password against config
    const config = await AuthConfigService.getInstance().getConfig();
    this.validatePassword(password, config);

    // Hash password and create user
    const hashedPassword = await hashPassword(password);
    const user = await db
      .insertInto('auth.users')
      .values({
        email,
        password: hashedPassword,
        email_verified: !config.require_email_verification,
        profile: { name: name || '' },
      })
      .returning(['id', 'email', 'email_verified', 'is_project_admin', 'profile', 'created_at'])
      .executeTakeFirstOrThrow();

    // Generate tokens
    const accessToken = await signAccessToken({
      sub: user.id,
      email: user.email,
      role: user.is_project_admin ? 'project_admin' : 'authenticated_user',
    });

    return {
      user: {
        id: user.id,
        email: user.email,
        email_verified: user.email_verified,
        profile: user.profile,
        created_at: user.created_at,
      },
      accessToken,
      requireEmailVerification: config.require_email_verification,
    };
  }

  /**
   * Login with email/password.
   */
  async login(email: string, password: string) {
    const user = await db
      .selectFrom('auth.users')
      .select(['id', 'email', 'password', 'email_verified', 'is_project_admin', 'is_anonymous', 'profile', 'created_at'])
      .where('email', '=', email)
      .executeTakeFirst();

    if (!user || !user.password) {
      throw new AppError('Invalid email or password', 401, ERROR_CODES.AUTH_INVALID_CREDENTIALS);
    }

    const valid = await verifyPassword(password, user.password);
    if (!valid) {
      throw new AppError('Invalid email or password', 401, ERROR_CODES.AUTH_INVALID_CREDENTIALS);
    }

    // Check email verification requirement
    const config = await AuthConfigService.getInstance().getConfig();
    if (config.require_email_verification && !user.email_verified) {
      throw new AppError('Email not verified', 403, ERROR_CODES.AUTH_EMAIL_NOT_VERIFIED,
        'Verify your email via POST /api/auth/email/send-verification');
    }

    const role = user.is_project_admin ? 'project_admin' : 'authenticated_user';
    const accessToken = await signAccessToken({ sub: user.id, email: user.email, role });

    return {
      user: {
        id: user.id,
        email: user.email,
        email_verified: user.email_verified,
        is_project_admin: user.is_project_admin,
        profile: user.profile,
        created_at: user.created_at,
      },
      accessToken,
    };
  }

  /**
   * Admin login.
   */
  async adminLogin(email: string, password: string) {
    const result = await this.login(email, password);
    if (!result.user.is_project_admin) {
      throw new AppError('Admin access required', 403, ERROR_CODES.AUTH_UNAUTHORIZED);
    }
    return result;
  }

  /**
   * Get user by ID.
   */
  async getUserById(userId: string) {
    const user = await db
      .selectFrom('auth.users')
      .select(['id', 'email', 'email_verified', 'is_project_admin', 'is_anonymous', 'profile', 'metadata', 'created_at', 'updated_at'])
      .where('id', '=', userId)
      .executeTakeFirst();

    if (!user) {
      throw new AppError('User not found', 404, ERROR_CODES.AUTH_USER_NOT_FOUND);
    }
    return user;
  }

  /**
   * Get user by email.
   */
  async getUserByEmail(email: string) {
    return db
      .selectFrom('auth.users')
      .select(['id', 'email', 'email_verified', 'is_project_admin', 'is_anonymous', 'profile', 'metadata', 'created_at', 'updated_at'])
      .where('email', '=', email)
      .executeTakeFirst();
  }

  /**
   * List users (admin only).
   */
  async listUsers(options: { limit: number; offset: number }) {
    const [users, countResult] = await Promise.all([
      db.selectFrom('auth.users')
        .select(['id', 'email', 'email_verified', 'is_project_admin', 'is_anonymous', 'profile', 'created_at', 'updated_at'])
        .where('is_anonymous', '=', false)
        .orderBy('created_at', 'desc')
        .limit(options.limit)
        .offset(options.offset)
        .execute(),
      db.selectFrom('auth.users')
        .select(sql`count(*)`.as('count'))
        .where('is_anonymous', '=', false)
        .executeTakeFirst(),
    ]);

    return { users, total: Number(countResult?.count ?? 0) };
  }

  /**
   * Update user profile.
   */
  async updateProfile(userId: string, profile: Record<string, unknown>) {
    const user = await db
      .updateTable('auth.users')
      .set({ profile })
      .where('id', '=', userId)
      .returning(['id', 'email', 'profile', 'updated_at'])
      .executeTakeFirst();

    if (!user) {
      throw new AppError('User not found', 404, ERROR_CODES.AUTH_USER_NOT_FOUND);
    }
    return user;
  }

  /**
   * Delete users by IDs.
   */
  async deleteUsers(userIds: string[]) {
    const result = await db
      .deleteFrom('auth.users')
      .where('id', 'in', userIds)
      .where('is_anonymous', '=', false)
      .execute();
    return { deleted: Number(result[0]?.numDeletedRows ?? 0) };
  }

  /**
   * Validate password against auth config requirements.
   */
  private validatePassword(password: string, config: { password_min_length: number; require_number: boolean; require_lowercase: boolean; require_uppercase: boolean; require_special_char: boolean }) {
    const errors: string[] = [];
    if (password.length < config.password_min_length) {
      errors.push(`Password must be at least ${config.password_min_length} characters`);
    }
    if (config.require_number && !/\d/.test(password)) {
      errors.push('Password must contain a number');
    }
    if (config.require_lowercase && !/[a-z]/.test(password)) {
      errors.push('Password must contain a lowercase letter');
    }
    if (config.require_uppercase && !/[A-Z]/.test(password)) {
      errors.push('Password must contain an uppercase letter');
    }
    if (config.require_special_char && !/[^a-zA-Z0-9]/.test(password)) {
      errors.push('Password must contain a special character');
    }
    if (errors.length > 0) {
      throw new AppError(errors.join('; '), 400, ERROR_CODES.AUTH_WEAK_PASSWORD);
    }
  }
}
