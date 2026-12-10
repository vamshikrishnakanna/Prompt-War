import { Router } from 'express';
import { HealthResponseSchema } from '../../shared/health.js';
import type { AppEnv } from '../config/env.js';

export function createHealthRouter(env: AppEnv): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    const payload = HealthResponseSchema.parse({
      status: 'ok',
      service: 'relief-swarm',
      version: '0.1.0',
      mode: env.USE_IN_MEMORY_FAKES ? 'fakes' : 'cloud',
      timestamp: new Date().toISOString(),
    });
    res.status(200).json(payload);
  });

  return router;
}
