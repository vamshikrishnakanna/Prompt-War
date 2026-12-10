import crypto from 'node:crypto';
import { Router } from 'express';
import { CreateSessionSchema, SessionResponseSchema } from '../../shared/api.js';
import {
  clearSessionCookie,
  createSessionToken,
  requireSession,
  setSessionCookie,
  type AuthenticatedRequest,
} from '../auth/session.js';
import type { AppEnv } from '../config/env.js';

export function createAuthRouter(env: AppEnv): Router {
  const router = Router();
  const isProd = env.NODE_ENV === 'production';

  router.post('/session', (req, res, next) => {
    try {
      const input = CreateSessionSchema.parse(req.body ?? {});
      const sessionId = `sess-${crypto.randomUUID().slice(0, 12)}`;
      const sandboxId = `sb-${crypto.randomUUID().slice(0, 12)}`;
      const token = createSessionToken(
        { sessionId, sandboxId, role: input.role, label: input.label },
        env.SESSION_SECRET,
      );
      setSessionCookie(res, token, isProd);
      const response = SessionResponseSchema.parse({
        sessionId,
        sandboxId,
        role: input.role,
        label: input.label,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      });
      res.status(201).json(response);
    } catch (err) {
      next(err);
    }
  });

  router.get('/session', requireSession(env.SESSION_SECRET), (req: AuthenticatedRequest, res) => {
    const s = req.session;
    if (!s) {
      res.status(401).end();
      return;
    }
    res.status(200).json({
      sessionId: s.sessionId,
      sandboxId: s.sandboxId,
      role: s.role,
      label: s.label,
      expiresAt: new Date(s.exp).toISOString(),
    });
  });

  router.post('/logout', (_req, res) => {
    clearSessionCookie(res, isProd);
    res.status(204).end();
  });

  return router;
}
