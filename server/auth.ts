import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

interface StoredPasswordHash {
  salt: string;
  hash: string;
  updatedAt: string;
}

interface SessionPayload {
  sub: string;
  iat: number;
  exp: number;
  ver: number;
}

// In-memory state for first-run claimed password and session revocation.
// When process.env.ACCESS_PASSWORD is set, it always overrides any claimed password.
let claimedPassword: StoredPasswordHash | null = null;
let sessionVersion = 1;
const revokedTokens = new Set<string>();

// Simple in-memory per-IP rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(
  ip: string,
  scope: string,
  maxRequests: number,
  windowMs: number,
): { allowed: boolean; retryAfterSec: number } {
  const key = `${scope}:${ip}`;
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now >= bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (bucket.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }
  bucket.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

export function getEnvPassword(): string | null {
  const val = process.env.ACCESS_PASSWORD?.trim();
  return val && val.length > 0 ? val : null;
}

export function isSetupRequired(): boolean {
  return getEnvPassword() === null && claimedPassword === null;
}

export function getAuthMode(): 'env' | 'claimed' | 'unconfigured' {
  if (getEnvPassword() !== null) return 'env';
  if (claimedPassword !== null) return 'claimed';
  return 'unconfigured';
}

function hashPassword(password: string): StoredPasswordHash {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived, updatedAt: new Date().toISOString() };
}

function verifyAgainstHash(password: string, record: StoredPasswordHash): boolean {
  const candidate = crypto.scryptSync(password, record.salt, 64);
  const stored = Buffer.from(record.hash, 'hex');
  if (candidate.length !== stored.length) return false;
  return crypto.timingSafeEqual(candidate, stored);
}

function verifyAgainstPlainEnv(candidate: string, envValue: string): boolean {
  const a = crypto.createHash('sha256').update(candidate, 'utf8').digest();
  const b = crypto.createHash('sha256').update(envValue, 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}

export function claimInitialPassword(password: string): { ok: boolean; error?: string } {
  if (getEnvPassword() !== null) {
    return {
      ok: false,
      error: 'Access password is already configured via server environment variables.',
    };
  }
  if (claimedPassword !== null) {
    return {
      ok: false,
      error: 'Access password has already been initialized. Please sign in.',
    };
  }
  if (typeof password !== 'string' || password.trim().length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters long.' };
  }
  if (password.length > 128) {
    return { ok: false, error: 'Password must be 128 characters or fewer.' };
  }
  claimedPassword = hashPassword(password);
  sessionVersion += 1;
  return { ok: true };
}

export function verifyPassword(password: string): boolean {
  if (typeof password !== 'string' || password.length === 0 || password.length > 128) {
    return false;
  }
  const envPass = getEnvPassword();
  if (envPass !== null) {
    return verifyAgainstPlainEnv(password, envPass);
  }
  if (claimedPassword !== null) {
    return verifyAgainstHash(password, claimedPassword);
  }
  return false;
}

export function updateClaimedPassword(
  currentPassword: string,
  newPassword: string,
): { ok: boolean; error?: string } {
  if (getEnvPassword() !== null) {
    return {
      ok: false,
      error:
        'Password is managed by the ACCESS_PASSWORD environment variable. Update it in Settings -> Secrets.',
    };
  }
  if (!verifyPassword(currentPassword)) {
    return { ok: false, error: 'Current password is incorrect.' };
  }
  if (typeof newPassword !== 'string' || newPassword.trim().length < 6 || newPassword.length > 128) {
    return { ok: false, error: 'New password must be between 6 and 128 characters.' };
  }
  claimedPassword = hashPassword(newPassword);
  sessionVersion += 1;
  revokedTokens.clear();
  return { ok: true };
}

function base64UrlEncode(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

function sign(data: string): string {
  return crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
}

export function issueSessionToken(): { token: string; expiresAt: string } {
  const now = Date.now();
  const payload: SessionPayload = {
    sub: 'jubayrix-researcher',
    iat: now,
    exp: now + SESSION_TTL_MS,
    ver: sessionVersion,
  };
  const encoded = base64UrlEncode(JSON.stringify(payload));
  const signature = sign(encoded);
  return {
    token: `${encoded}.${signature}`,
    expiresAt: new Date(payload.exp).toISOString(),
  };
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token || revokedTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  const expectedSig = sign(encoded);
  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const payload = JSON.parse(base64UrlDecode(encoded)) as SessionPayload;
    if (
      typeof payload.exp !== 'number' ||
      Date.now() >= payload.exp ||
      payload.ver !== sessionVersion
    ) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function revokeSingleToken(token: string): void {
  if (token) {
    revokedTokens.add(token);
    if (revokedTokens.size > 500) {
      const oldest = revokedTokens.values().next().value;
      if (oldest) revokedTokens.delete(oldest);
    }
  }
}

export function revokeAllSessions(): void {
  sessionVersion += 1;
  revokedTokens.clear();
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  next();
}
