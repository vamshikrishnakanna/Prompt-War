import crypto from 'node:crypto';
import { Router } from 'express';
import type { AuthenticatedRequest } from '../auth/session.js';
import type { SandboxEventBus } from '../services/eventBus.js';

export function createEventsRouter(eventBus: SandboxEventBus): Router {
  const router = Router();

  router.get('/', (req: AuthenticatedRequest, res) => {
    const s = req.session;
    if (!s) {
      res.status(401).end();
      return;
    }
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();
    res.write(`event: connected\ndata: ${JSON.stringify({ sandboxId: s.sandboxId })}\n\n`);

    const clientId = crypto.randomUUID();
    const unsubscribe = eventBus.subscribe(clientId, s.sandboxId, res);
    const keepAlive = setInterval(() => {
      res.write(': ping\n\n');
    }, 20_000);
    keepAlive.unref();

    req.on('close', () => {
      clearInterval(keepAlive);
      unsubscribe();
    });
  });

  return router;
}
