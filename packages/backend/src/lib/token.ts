import * as jose from 'jose';
import { createHmac } from 'crypto';
import { env } from '../env.js';

const secret = new TextEncoder().encode(env.JWT_SECRET);
const ALG = 'HS256';
const ISSUER = 'syntra';

// Token TTLs — all tokens expire (improvement over v1)
const ACCESS_TOKEN_TTL = '15m';
const REFRESH_TOKEN_TTL = '7d';
const ANON_TOKEN_TTL = '24h';
const API_KEY_TOKEN_TTL = '365d';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: string;
}

// ── Sign tokens ──

export async function signAccessToken(payload: AccessTokenPayload): Promise<string> {
  return new jose.SignJWT({ ...payload })
    .setProtectedHeader({ alg: ALG })
    .setIssuedAt()
    .setExpirationTime(ACCESS_TOKEN_TTL)
    .setIssuer(ISSUER)
    .sign(secret);
}

export async function signRefreshToken(userId: string): Promise<string> {
  return new jose.SignJWT({ sub: userId, type: 'refresh' })
    .setProtectedHeader({ alg: ALG })
    .setIssuedAt()
    .setExpirationTime(REFRESH_TOKEN_TTL)
    .setIssuer(ISSUER)
    .sign(secret);
}

export async function signAnonToken(): Promise<string> {
  return new jose.SignJWT({
    sub: '00000000-0000-0000-0000-000000000000',
    email: 'anon@syntra.local',
    role: 'anon',
    type: 'anon',
  })
    .setProtectedHeader({ alg: ALG })
    .setIssuedAt()
    .setExpirationTime(ANON_TOKEN_TTL)
    .setIssuer(ISSUER)
    .sign(secret);
}

export async function signApiKeyToken(keyId: string): Promise<string> {
  return new jose.SignJWT({
    sub: keyId,
    role: 'project_admin',
    type: 'api_key',
  })
    .setProtectedHeader({ alg: ALG })
    .setIssuedAt()
    .setExpirationTime(API_KEY_TOKEN_TTL)
    .setIssuer(ISSUER)
    .sign(secret);
}

// ── Verify tokens ──

export async function verifyAccessToken(token: string): Promise<AccessTokenPayload> {
  const { payload } = await jose.jwtVerify(token, secret, {
    algorithms: [ALG],
    issuer: ISSUER,
  });
  return {
    sub: payload.sub as string,
    email: payload.email as string,
    role: payload.role as string,
  };
}

export async function verifyRefreshToken(token: string): Promise<{ sub: string }> {
  const { payload } = await jose.jwtVerify(token, secret, {
    algorithms: [ALG],
    issuer: ISSUER,
  });
  if (payload.type !== 'refresh') {
    throw new Error('Invalid token type: expected refresh');
  }
  return { sub: payload.sub as string };
}

// ── CSRF ──

export function generateCsrfToken(refreshToken: string): string {
  return createHmac('sha256', env.JWT_SECRET).update(refreshToken).digest('hex');
}

export function verifyCsrfToken(csrfToken: string, refreshToken: string): boolean {
  const expected = generateCsrfToken(refreshToken);
  // Timing-safe comparison
  if (csrfToken.length !== expected.length) return false;
  let result = 0;
  for (let i = 0; i < csrfToken.length; i++) {
    result |= csrfToken.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return result === 0;
}
