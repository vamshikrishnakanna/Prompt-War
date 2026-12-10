import { Router } from 'express';
import { z } from 'zod';
import { CreateOrderRequestSchema, PaginationQuerySchema } from '../../shared/api.js';
import type { AuthenticatedRequest } from '../auth/session.js';
import type { SandboxRepositories } from '../repositories/interfaces.js';
import type { OrderService } from '../services/orderService.js';

const BatchOrdersSchema = z.object({
  requests: z.array(CreateOrderRequestSchema).min(2).max(5),
});

export function createDashboardRouter(
  orderService: OrderService,
  repos: SandboxRepositories,
): Router {
  const router = Router();

  router.get('/dashboard', async (req: AuthenticatedRequest, res, next) => {
    try {
      const s = req.session;
      if (!s) {
        res.status(401).end();
        return;
      }
      const { offset, limit } = PaginationQuerySchema.parse(req.query);
      const state = await orderService.getDashboardState(s.sandboxId, s.role, offset, limit);
      res.status(200).json(state);
    } catch (err) {
      next(err);
    }
  });

  router.get('/orders', async (req: AuthenticatedRequest, res, next) => {
    try {
      const s = req.session;
      if (!s) {
        res.status(401).end();
        return;
      }
      const { offset, limit } = PaginationQuerySchema.parse(req.query);
      const page = await repos.orders.listOrders(s.sandboxId, offset, limit);
      res.status(200).json({ ...page, offset, limit });
    } catch (err) {
      next(err);
    }
  });

  router.post('/orders', async (req: AuthenticatedRequest, res, next) => {
    try {
      const s = req.session;
      if (!s) {
        res.status(401).end();
        return;
      }
      const input = CreateOrderRequestSchema.parse(req.body);
      const order = await orderService.createAndCoordinateOrder(
        s.sandboxId,
        input.freeText,
        input.urgencyOverride,
      );
      res.status(201).json(order);
    } catch (err) {
      next(err);
    }
  });

  router.post('/orders/batch', async (req: AuthenticatedRequest, res, next) => {
    try {
      const s = req.session;
      if (!s) {
        res.status(401).end();
        return;
      }
      const input = BatchOrdersSchema.parse(req.body);
      const orders = await orderService.createCompetingOrders(s.sandboxId, input.requests);
      res.status(201).json({ orders });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
