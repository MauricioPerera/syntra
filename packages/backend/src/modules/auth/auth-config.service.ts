import { db } from '../../db/client.js';
import { AppError } from '../../lib/errors.js';
import { ERROR_CODES } from '@syntra/shared';

interface AuthConfig {
  id: string;
  verify_email_method: string;
  reset_password_method: string;
  sign_in_redirect_to: string | null;
  require_email_verification: boolean;
  password_min_length: number;
  require_number: boolean;
  require_lowercase: boolean;
  require_uppercase: boolean;
  require_special_char: boolean;
  session_timeout: number;
}

export class AuthConfigService {
  private static instance: AuthConfigService;

  static getInstance(): AuthConfigService {
    if (!AuthConfigService.instance) {
      AuthConfigService.instance = new AuthConfigService();
    }
    return AuthConfigService.instance;
  }

  async getConfig(): Promise<AuthConfig> {
    const config = await db
      .selectFrom('auth.configs')
      .selectAll()
      .executeTakeFirst();

    if (!config) {
      throw new AppError('Auth configuration not found', 500, ERROR_CODES.INTERNAL_ERROR);
    }

    return config as AuthConfig;
  }

  async getPublicConfig() {
    const config = await this.getConfig();
    // Return only fields safe for public consumption
    return {
      require_email_verification: config.require_email_verification,
      verify_email_method: config.verify_email_method,
      password_min_length: config.password_min_length,
      require_number: config.require_number,
      require_lowercase: config.require_lowercase,
      require_uppercase: config.require_uppercase,
      require_special_char: config.require_special_char,
    };
  }

  async updateConfig(updates: Partial<Omit<AuthConfig, 'id'>>) {
    const config = await this.getConfig();
    const updated = await db
      .updateTable('auth.configs')
      .set(updates)
      .where('id', '=', config.id)
      .returningAll()
      .executeTakeFirstOrThrow();
    return updated;
  }
}
