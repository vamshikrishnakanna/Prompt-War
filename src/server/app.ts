import cors from 'cors';
import express, { type Express } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import fs from 'node:fs';
import path from 'node:path';
import { requireRole, requireSession } from './auth/session.js';
import type { AppEnv } from './config/env.js';
import { createContainer, type AppContainer, type ContainerOverrides } from './container.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createAuthRouter } from './routes/auth.js';
import { createDashboardRouter } from './routes/dashboard.js';
import { createEventsRouter } from './routes/events.js';
import { createHealthRouter } from './routes/health.js';
import { createSimulationRouter } from './routes/simulation.js';

export interface AppWithContainer {
  app: Express;
  container: AppContainer;
}

export function createAppWithContainer(
  env: AppEnv,
  overrides: ContainerOverrides = {},
  rateLimitMax = 120,
): AppWithContainer {
  const app = express();
  const container = createContainer(env, overrides);
  app.set('trust proxy', 1);

  app.use(
    helmet({
      hsts: env.NODE_ENV === 'production',
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'https://*.tile.openstreetmap.org'],
          connectSrc: ["'self'"],
          fontSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          upgradeInsecureRequests: env.NODE_ENV === 'production' ? [] : null,
        },
      },
    }),
  );

  app.use(
    cors({
      origin: env.ALLOWED_ORIGIN ? [env.ALLOWED_ORIGIN] : false,
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '64kb' }));
  app.use(
    '/api',
    rateLimit({
      windowMs: 60_000,
      limit: rateLimitMax,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
    }),
  );

  app.use('/health', createHealthRouter(env));
  app.use('/api/auth', createAuthRouter(env));

  const authGate = requireSession(env.SESSION_SECRET);
  app.use('/api', authGate, createDashboardRouter(container.orderService, container.repos));
  app.use('/api/events', authGate, createEventsRouter(container.eventBus));
  app.use(
    '/api/simulation',
    authGate,
    requireRole('dispatcher'),
    createSimulationRouter(container.simulationService),
  );

  const clientDir = path.resolve(process.cwd(), 'dist/client');
  if (fs.existsSync(clientDir)) {
    app.use(express.static(clientDir));
    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path === '/health') {
        next();
        return;
      }
      res.sendFile(path.join(clientDir, 'index.html'));
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);
  return { app, container };
}

export function createApp(env: AppEnv): Express {
  return createAppWithContainer(env).app;
}
