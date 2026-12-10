import { Router } from 'express';
import {
  SimulationBlockRoadSchema,
  SimulationBreakdownSchema,
  SimulationFloodSchema,
} from '../../shared/api.js';
import type { AuthenticatedRequest } from '../auth/session.js';
import type { SimulationService } from '../services/simulationService.js';

export function createSimulationRouter(simService: SimulationService): Router {
  const router = Router();

  router.post('/flood', async (req: AuthenticatedRequest, res, next) => {
    try {
      const s = req.session;
      if (!s) {
        res.status(401).end();
        return;
      }
      const input = SimulationFloodSchema.parse(req.body ?? {});
      const hazard = await simService.triggerFloodScenario(s.sandboxId, input);
      res.status(201).json({ hazard });
    } catch (err) {
      next(err);
    }
  });

  router.post('/block-road', async (req: AuthenticatedRequest, res, next) => {
    try {
      const s = req.session;
      if (!s) {
        res.status(401).end();
        return;
      }
      const input = SimulationBlockRoadSchema.parse(req.body);
      await simService.triggerRoadBlock(s.sandboxId, input.edgeId, input.blocked);
      res.status(200).json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.post('/breakdown', async (req: AuthenticatedRequest, res, next) => {
    try {
      const s = req.session;
      if (!s) {
        res.status(401).end();
        return;
      }
      const input = SimulationBreakdownSchema.parse(req.body);
      await simService.triggerVehicleBreakdown(s.sandboxId, input.vehicleId);
      res.status(200).json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.post('/tick', async (req: AuthenticatedRequest, res, next) => {
    try {
      const s = req.session;
      if (!s) {
        res.status(401).end();
        return;
      }
      await simService.tickSandbox(s.sandboxId);
      res.status(200).json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.post('/reset', async (req: AuthenticatedRequest, res, next) => {
    try {
      const s = req.session;
      if (!s) {
        res.status(401).end();
        return;
      }
      await simService.resetSandbox(s.sandboxId);
      res.status(200).json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
