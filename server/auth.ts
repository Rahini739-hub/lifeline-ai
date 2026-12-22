import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { db, sha256 } from './db.ts';

export interface AuthUser {
  id: string;
  fullName: string;
  displayName: string;
  email: string;
  role: 'donor' | 'requester' | 'admin';
  phone: string | null;
  district: string;
  city: string;
  town: string | null;
  village: string | null;
  pincode: string | null;
  preferredLanguage: 'en' | 'ta';
  emailVerified: boolean;
  themePreference: 'light' | 'dark';
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      sessionTokenHash?: string;
    }
  }
}

export function mapUserRow(row: Record<string, unknown>): AuthUser {
  return {
    id: String(row.id),
    fullName: String(row.full_name),
    displayName: String(row.display_name),
    email: String(row.email),
    role: row.role as AuthUser['role'],
    phone: row.phone ? String(row.phone) : null,
    district: String(row.district),
    city: String(row.city),
    town: row.town ? String(row.town) : null,
    village: row.village ? String(row.village) : null,
    pincode: row.pincode ? String(row.pincode) : null,
    preferredLanguage: (row.preferred_language === 'ta' ? 'ta' : 'en'),
    emailVerified: Boolean(row.email_verified),
    themePreference: (row.theme_preference === 'dark' ? 'dark' : 'light'),
  };
}

export function createSession(userId: string): { token: string; expiresAt: string } {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = sha256(token);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(
    tokenHash,
    userId,
    expiresAt
  );
  return { token, expiresAt };
}

export function getUserByToken(token: string | undefined): { user: AuthUser; tokenHash: string } | null {
  if (!token || token.length < 16) return null;
  const tokenHash = sha256(token);
  const row = db
    .prepare(
      `SELECT u.* FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > datetime('now') AND u.is_active = 1`
    )
    .get(tokenHash) as Record<string, unknown> | undefined;
  if (!row) return null;
  return { user: mapUserRow(row), tokenHash };
}

function extractBearer(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim();
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const found = getUserByToken(extractBearer(req));
  if (found) {
    req.user = found.user;
    req.sessionTokenHash = found.tokenHash;
  }
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const found = getUserByToken(extractBearer(req));
  if (!found) {
    res.status(401).json({ error: 'Authentication required', code: 'UNAUTHORIZED' });
    return;
  }
  req.user = found.user;
  req.sessionTokenHash = found.tokenHash;
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const found = getUserByToken(extractBearer(req));
  if (!found) {
    res.status(401).json({ error: 'Authentication required', code: 'UNAUTHORIZED' });
    return;
  }
  if (found.user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator privileges required', code: 'FORBIDDEN' });
    return;
  }
  req.user = found.user;
  req.sessionTokenHash = found.tokenHash;
  next();
}

export function logAudit(
  actorId: string | null,
  action: string,
  targetType: string,
  targetId: string | null,
  metadata?: Record<string, unknown>
) {
  db.prepare(
    'INSERT INTO audit_logs (id, actor_id, action, target_type, target_id, metadata) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(
    `aud-${crypto.randomUUID()}`,
    actorId,
    action,
    targetType,
    targetId,
    metadata ? JSON.stringify(metadata) : null
  );
}

// Simple sliding-window in-memory rate limiter
const rateBuckets = new Map<string, number[]>();

export function rateLimit(maxRequests: number, windowMs: number, keyPrefix: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();
    const hits = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
    if (hits.length >= maxRequests) {
      res.status(429).json({
        error: 'Too many requests. Please wait a moment and try again.',
        code: 'RATE_LIMITED',
      });
      return;
    }
    hits.push(now);
    rateBuckets.set(key, hits);
    next();
  };
}
