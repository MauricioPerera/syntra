import { createTestApp, getAdminToken, getUserToken, jsonRequest } from '../helpers.js';

// ── Mock services — use vi.hoisted() so variables are available inside vi.mock() factories ──

const {
  mockAuthService,
  mockAuthConfigService,
  mockAuthOtpService,
  mockOAuthPkceService,
  mockOAuthConfigService,
} = vi.hoisted(() => ({
  mockAuthService: {
    register: vi.fn(),
    login: vi.fn(),
    adminLogin: vi.fn(),
    getUserById: vi.fn(),
    getUserByEmail: vi.fn(),
    listUsers: vi.fn(),
    updateProfile: vi.fn(),
    deleteUsers: vi.fn(),
  },
  mockAuthConfigService: {
    getConfig: vi.fn(),
    getPublicConfig: vi.fn(),
    updateConfig: vi.fn(),
  },
  mockAuthOtpService: {
    generateCode: vi.fn(),
    generateToken: vi.fn(),
    verify: vi.fn(),
    markEmailVerified: vi.fn(),
    cleanupExpired: vi.fn(),
  },
  mockOAuthPkceService: {
    getAuthorizationUrl: vi.fn(),
    exchangeCode: vi.fn(),
  },
  mockOAuthConfigService: {
    listConfigs: vi.fn(),
    getConfigByProvider: vi.fn(),
    upsertConfig: vi.fn(),
    deleteConfig: vi.fn(),
    getEnabledProviders: vi.fn(),
    getProvider: vi.fn(),
  },
}));

vi.mock('../../src/modules/auth/auth.service.js', () => ({
  AuthService: {
    getInstance: () => mockAuthService,
  },
}));

vi.mock('../../src/modules/auth/auth-config.service.js', () => ({
  AuthConfigService: {
    getInstance: () => mockAuthConfigService,
  },
}));

vi.mock('../../src/modules/auth/auth-otp.service.js', () => ({
  AuthOtpService: {
    getInstance: () => mockAuthOtpService,
  },
}));

vi.mock('../../src/modules/auth/oauth-pkce.service.js', () => ({
  OAuthPkceService: {
    getInstance: () => mockOAuthPkceService,
  },
}));

vi.mock('../../src/modules/auth/oauth-config.service.js', () => ({
  OAuthConfigService: {
    getInstance: () => mockOAuthConfigService,
  },
}));

// ── Tests ──

describe('Auth module', () => {
  const app = createTestApp();
  let adminToken: string;
  let userToken: string;

  beforeAll(async () => {
    adminToken = await getAdminToken();
    userToken = await getUserToken();
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ─────────────────────────────────────────────
  // Registration — POST /api/auth/users
  // ─────────────────────────────────────────────

  describe('POST /api/auth/users', () => {
    it('returns 400 when email is missing', async () => {
      const res = await jsonRequest(app, 'POST', '/api/auth/users', {
        body: { password: 'Str0ngP@ss!' },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe('INVALID_INPUT');
      expect(body.message).toContain('Email and password are required');
      expect(body.statusCode).toBe(400);
      expect(mockAuthService.register).not.toHaveBeenCalled();
    });

    it('returns 400 when password is missing', async () => {
      const res = await jsonRequest(app, 'POST', '/api/auth/users', {
        body: { email: 'user@example.com' },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe('INVALID_INPUT');
      expect(body.message).toContain('Email and password are required');
      expect(mockAuthService.register).not.toHaveBeenCalled();
    });

    it('returns 201 with valid email and password', async () => {
      mockAuthService.register.mockResolvedValue({
        user: {
          id: 'user-uuid-1',
          email: 'new@example.com',
          email_verified: false,
          profile: { name: 'New User' },
          created_at: '2026-01-01T00:00:00Z',
        },
        accessToken: 'mock-access-token',
        requireEmailVerification: false,
      });

      const res = await jsonRequest(app, 'POST', '/api/auth/users', {
        body: { email: 'new@example.com', password: 'Str0ngP@ss!', name: 'New User' },
      });

      expect(res.status).toBe(201);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.statusCode).toBe(201);
      expect(body.data.user.email).toBe('new@example.com');
      expect(body.data.accessToken).toBe('mock-access-token');
      expect(mockAuthService.register).toHaveBeenCalledWith(
        'new@example.com',
        'Str0ngP@ss!',
        'New User',
      );
    });
  });

  // ─────────────────────────────────────────────
  // Login — POST /api/auth/sessions
  // ─────────────────────────────────────────────

  describe('POST /api/auth/sessions', () => {
    it('returns 400 when email is missing', async () => {
      const res = await jsonRequest(app, 'POST', '/api/auth/sessions', {
        body: { password: 'password123' },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe('INVALID_INPUT');
      expect(body.message).toContain('Email and password are required');
      expect(mockAuthService.login).not.toHaveBeenCalled();
    });

    it('returns 400 when password is missing', async () => {
      const res = await jsonRequest(app, 'POST', '/api/auth/sessions', {
        body: { email: 'user@example.com' },
      });

      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toBe('INVALID_INPUT');
      expect(mockAuthService.login).not.toHaveBeenCalled();
    });

    it('returns 200 with valid credentials', async () => {
      mockAuthService.login.mockResolvedValue({
        user: {
          id: 'user-uuid-1',
          email: 'user@example.com',
          email_verified: true,
          is_project_admin: false,
          profile: { name: 'Test User' },
          created_at: '2026-01-01T00:00:00Z',
        },
        accessToken: 'mock-access-token',
      });

      const res = await jsonRequest(app, 'POST', '/api/auth/sessions', {
        body: { email: 'user@example.com', password: 'Str0ngP@ss!' },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.data.user.email).toBe('user@example.com');
      expect(body.data.accessToken).toBe('mock-access-token');
      expect(mockAuthService.login).toHaveBeenCalledWith('user@example.com', 'Str0ngP@ss!');
    });
  });

  // ─────────────────────────────────────────────
  // Current session — GET /api/auth/sessions/current
  // ─────────────────────────────────────────────

  describe('GET /api/auth/sessions/current', () => {
    it('returns 401 without authentication', async () => {
      const res = await jsonRequest(app, 'GET', '/api/auth/sessions/current');

      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error).toBeDefined();
      expect(body.statusCode).toBe(401);
    });

    it('returns 200 with the current user for a valid token', async () => {
      mockAuthService.getUserById.mockResolvedValue({
        id: '00000000-0000-0000-0000-000000000002',
        email: 'user@test.local',
        email_verified: true,
        is_project_admin: false,
        profile: { name: 'Test User' },
        created_at: '2026-01-01T00:00:00Z',
      });

      const res = await jsonRequest(app, 'GET', '/api/auth/sessions/current', {
        token: userToken,
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.data.user.email).toBe('user@test.local');
      expect(mockAuthService.getUserById).toHaveBeenCalledWith(
        '00000000-0000-0000-0000-000000000002',
      );
    });
  });

  // ─────────────────────────────────────────────
  // List users (admin) — GET /api/auth/users
  // ─────────────────────────────────────────────

  describe('GET /api/auth/users', () => {
    it('returns 401 without authentication', async () => {
      const res = await jsonRequest(app, 'GET', '/api/auth/users');

      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error).toBeDefined();
      expect(body.statusCode).toBe(401);
    });

    it('returns 403 when accessed with a regular user token', async () => {
      const res = await jsonRequest(app, 'GET', '/api/auth/users', {
        token: userToken,
      });

      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body.error).toBe('AUTH_UNAUTHORIZED');
    });

    it('returns 200 with user list for admin', async () => {
      mockAuthService.listUsers.mockResolvedValue({
        users: [
          { id: 'u1', email: 'a@test.local', is_project_admin: true },
          { id: 'u2', email: 'b@test.local', is_project_admin: false },
        ],
        total: 2,
      });

      const res = await jsonRequest(app, 'GET', '/api/auth/users', {
        token: adminToken,
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(Array.isArray(body.data)).toBe(true);
      expect(body.data).toHaveLength(2);
      expect(body.pagination).toBeDefined();
      expect(body.pagination.total).toBe(2);
      expect(mockAuthService.listUsers).toHaveBeenCalledWith({ limit: 50, offset: 0 });
    });
  });

  // ─────────────────────────────────────────────
  // Profile update — PATCH /api/auth/profiles/current
  // ─────────────────────────────────────────────

  describe('PATCH /api/auth/profiles/current', () => {
    it('returns 401 without authentication', async () => {
      const res = await jsonRequest(app, 'PATCH', '/api/auth/profiles/current', {
        body: { name: 'Updated Name' },
      });

      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error).toBeDefined();
      expect(body.statusCode).toBe(401);
    });

    it('returns 200 and updates the profile for an authenticated user', async () => {
      mockAuthService.updateProfile.mockResolvedValue({
        id: '00000000-0000-0000-0000-000000000002',
        email: 'user@test.local',
        profile: { name: 'Updated Name' },
        updated_at: '2026-01-02T00:00:00Z',
      });

      const res = await jsonRequest(app, 'PATCH', '/api/auth/profiles/current', {
        token: userToken,
        body: { name: 'Updated Name' },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.data.profile.name).toBe('Updated Name');
      expect(mockAuthService.updateProfile).toHaveBeenCalledWith(
        '00000000-0000-0000-0000-000000000002',
        { name: 'Updated Name' },
      );
    });
  });

  // ─────────────────────────────────────────────
  // Public config — GET /api/auth/public-config
  // ─────────────────────────────────────────────

  describe('GET /api/auth/public-config', () => {
    it('returns 200 without requiring authentication', async () => {
      mockAuthConfigService.getPublicConfig.mockResolvedValue({
        require_email_verification: false,
        verify_email_method: 'code',
        password_min_length: 8,
        require_number: true,
        require_lowercase: true,
        require_uppercase: false,
        require_special_char: false,
      });

      const res = await jsonRequest(app, 'GET', '/api/auth/public-config');

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.data.password_min_length).toBe(8);
      expect(body.data.require_number).toBe(true);
      expect(mockAuthConfigService.getPublicConfig).toHaveBeenCalledOnce();
    });
  });

  // ─────────────────────────────────────────────
  // Auth config (admin) — GET /api/auth/config
  // ─────────────────────────────────────────────

  describe('GET /api/auth/config', () => {
    it('returns 401 without authentication', async () => {
      const res = await jsonRequest(app, 'GET', '/api/auth/config');

      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error).toBeDefined();
      expect(body.statusCode).toBe(401);
    });

    it('returns 403 when accessed with a regular user token', async () => {
      const res = await jsonRequest(app, 'GET', '/api/auth/config', {
        token: userToken,
      });

      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body.error).toBe('AUTH_UNAUTHORIZED');
    });

    it('returns 200 with full config for admin', async () => {
      const fullConfig = {
        id: 'config-1',
        verify_email_method: 'code',
        reset_password_method: 'code',
        sign_in_redirect_to: null,
        require_email_verification: false,
        password_min_length: 8,
        require_number: true,
        require_lowercase: true,
        require_uppercase: false,
        require_special_char: false,
        session_timeout: 3600,
      };
      mockAuthConfigService.getConfig.mockResolvedValue(fullConfig);

      const res = await jsonRequest(app, 'GET', '/api/auth/config', {
        token: adminToken,
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.data.session_timeout).toBe(3600);
      expect(body.data.require_email_verification).toBe(false);
      expect(mockAuthConfigService.getConfig).toHaveBeenCalledOnce();
    });
  });

  // ─────────────────────────────────────────────
  // Update auth config (admin) — PUT /api/auth/config
  // ─────────────────────────────────────────────

  describe('PUT /api/auth/config', () => {
    it('returns 403 when accessed with a regular user token', async () => {
      const res = await jsonRequest(app, 'PUT', '/api/auth/config', {
        token: userToken,
        body: { password_min_length: 12 },
      });

      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body.error).toBe('AUTH_UNAUTHORIZED');
      expect(mockAuthConfigService.updateConfig).not.toHaveBeenCalled();
    });

    it('returns 200 with updated config for admin', async () => {
      mockAuthConfigService.updateConfig.mockResolvedValue({
        id: 'config-1',
        password_min_length: 12,
        require_email_verification: true,
      });

      const res = await jsonRequest(app, 'PUT', '/api/auth/config', {
        token: adminToken,
        body: { password_min_length: 12, require_email_verification: true },
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.data.password_min_length).toBe(12);
      expect(mockAuthConfigService.updateConfig).toHaveBeenCalledWith({
        password_min_length: 12,
        require_email_verification: true,
      });
    });
  });

  // ─────────────────────────────────────────────
  // Anon token (admin) — POST /api/auth/tokens/anon
  // ─────────────────────────────────────────────

  describe('POST /api/auth/tokens/anon', () => {
    it('returns 401 without authentication', async () => {
      const res = await jsonRequest(app, 'POST', '/api/auth/tokens/anon');

      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error).toBeDefined();
      expect(body.statusCode).toBe(401);
    });

    it('returns 403 when accessed with a regular user token', async () => {
      const res = await jsonRequest(app, 'POST', '/api/auth/tokens/anon', {
        token: userToken,
      });

      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body.error).toBe('AUTH_UNAUTHORIZED');
    });

    it('returns 200 with an anon token for admin', async () => {
      const res = await jsonRequest(app, 'POST', '/api/auth/tokens/anon', {
        token: adminToken,
      });

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.data.token).toBeDefined();
      expect(typeof body.data.token).toBe('string');
    });
  });

  // ─────────────────────────────────────────────
  // Logout — POST /api/auth/logout
  // ─────────────────────────────────────────────

  describe('POST /api/auth/logout', () => {
    it('returns 200 and clears the session', async () => {
      const res = await jsonRequest(app, 'POST', '/api/auth/logout');

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.data.message).toBe('Logged out');
    });
  });

  // ─────────────────────────────────────────────
  // OAuth providers (public) — GET /api/auth/oauth/providers
  // ─────────────────────────────────────────────

  describe('GET /api/auth/oauth/providers', () => {
    it('returns 200 with enabled providers without auth', async () => {
      mockOAuthConfigService.getEnabledProviders.mockResolvedValue(['google', 'github']);

      const res = await jsonRequest(app, 'GET', '/api/auth/oauth/providers');

      expect(res.status).toBe(200);
      const body = await res.json();
      expect(body.success).toBe(true);
      expect(body.data.providers).toEqual(['google', 'github']);
      expect(mockOAuthConfigService.getEnabledProviders).toHaveBeenCalledOnce();
    });
  });
});
