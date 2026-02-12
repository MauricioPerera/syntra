/**
 * Vitest global setup — sets required env vars BEFORE any app code imports.
 */

// Set test environment variables
process.env.NODE_ENV = 'test';
process.env.PORT = '7199';
process.env.JWT_SECRET = 'test-jwt-secret-at-least-32-characters-long';
process.env.ENCRYPTION_KEY = 'test-encryption-key-32-chars-min';
process.env.ADMIN_EMAIL = 'admin@test.local';
process.env.ADMIN_PASSWORD = 'TestAdmin123!';
process.env.POSTGRES_HOST = 'localhost';
process.env.POSTGRES_PORT = '5432';
process.env.POSTGRES_DB = 'syntra_test';
process.env.POSTGRES_USER = 'postgres';
process.env.POSTGRES_PASSWORD = 'test-password';
process.env.CORS_ORIGINS = 'http://localhost:3000';
process.env.STORAGE_PROVIDER = 'local';
process.env.LOCAL_STORAGE_PATH = './data/test-storage';
