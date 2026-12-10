import type { NextFunction, Request, Response } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { RoleSchema, type Role } from '../../shared/domain.js';
import { AppError } from '../middleware/errorHandler.js';

export const SESSION_COOKIE_NAME = 'relief_session';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

const SessionPayloadSchema = z.object({
  sessionId: z.string(),
  sandboxId: z.string(),
  role: RoleSchema,
  label: z.string(),
  exp: z.number().int(),
});

export type SessionPayload = z.infer<typeof SessionPayloadSchema>;

export interface AuthenticatedRequest extends Request {
  session?: SessionPayload;
}

function signPayload(encodedPayload: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(encodedPayload).digest('base64url');
}

export function createSessionToken(payload: Omit<SessionPayload, 'exp'>, secret: string): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const signature = signPayload(encoded, secret);
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token: string, secret: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) {
    return null;
  }
  const expectedSig = signPayload(encoded, secret);
  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return null;
  }
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }
  try {
    const raw: unknown = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    const parsed = SessionPayloadSchema.safeParse(raw);
    if (!parsed.success || parsed.data.exp < Date.now()) {
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) {
    return {};
  }
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) {
      continue;
    }
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      result[key] = decodeURIComponent(val);
    }
  }
  return result;
}

export function setSessionCookie(res: Response, token: string, isProd: boolean): void {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    maxAge: SESSION_TTL_MS,
    path: '/',
  });
}

export function clearSessionCookie(res: Response, isProd: boolean): void {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/',
  });
}

export function requireSession(secret: string) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[SESSION_COOKIE_NAME];
    if (!token) {
      next(new AppError(401, 'UNAUTHORIZED', 'A valid guest session cookie is required.'));
      return;
    }
    const session = verifySessionToken(token, secret);
    if (!session) {
      next(new AppError(401, 'UNAUTHORIZED', 'Session is invalid or expired.'));
      return;
    }
    req.session = session;
    next();
  };
}

export function requireRole(role: Role) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.session) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required.'));
      return;
    }
    if (req.session.role !== role) {
      next(new AppError(403, 'FORBIDDEN', `Role '${role}' is required for this operation.`));
      return;
    }
    next();
  };
}
