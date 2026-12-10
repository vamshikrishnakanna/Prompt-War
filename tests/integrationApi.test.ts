import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createAppWithContainer } from '../src/server/app.js';
import { loadEnv } from '../src/server/config/env.js';
import type { LlmProvider } from '../src/server/providers/llmProvider.js';

function getCookies(res: request.Response): string[] {
  const raw = res.headers['set-cookie'];
  return Array.isArray(raw) ? raw : raw ? [raw] : [];
}

describe('Integration: Auth, Roles, Isolation, Rate Limit & Autonomous Flows', () => {
  it('enforces signed session cookies, roles, and sandbox isolation', async () => {
    const { app } = createAppWithContainer(loadEnv());

    const unauth = await request(app).get('/api/dashboard');
    expect(unauth.status).toBe(401);

    const tampered = await request(app)
      .get('/api/dashboard')
      .set('Cookie', ['relief_session=invalid.signature']);
    expect(tampered.status).toBe(401);

    const reqSession = await request(app)
      .post('/api/auth/session')
      .send({ role: 'requester', label: 'Requester' });
    expect(reqSession.status).toBe(201);
    const reqCookie = getCookies(reqSession);

    const forbiddenSim = await request(app)
      .post('/api/simulation/flood')
      .set('Cookie', reqCookie)
      .send({});
    expect(forbiddenSim.status).toBe(403);

    const orderRes = await request(app)
      .post('/api/orders')
      .set('Cookie', reqCookie)
      .send({ freeText: 'Urgent 100 water liters for 80 people at Koramangala' });
    expect(orderRes.status).toBe(201);

    const otherGuest = await request(app)
      .post('/api/auth/session')
      .send({ role: 'dispatcher', label: 'Guest B' });
    const otherDash = await request(app)
      .get('/api/dashboard')
      .set('Cookie', getCookies(otherGuest));
    expect(otherDash.status).toBe(200);
    expect((otherDash.body as { orders: unknown[] }).orders).toHaveLength(0);
  });

  it('enforces API rate limiting (429)', async () => {
    const { app } = createAppWithContainer(loadEnv(), {}, 3);
    await request(app).post('/api/auth/session').send({});
    await request(app).post('/api/auth/session').send({});
    await request(app).post('/api/auth/session').send({});
    const fourth = await request(app).post('/api/auth/session').send({});
    expect(fourth.status).toBe(429);
  });

  it('completes full order to DELIVERED and reroutes on blocked road', async () => {
    const { app } = createAppWithContainer(loadEnv());
    const sess = await request(app).post('/api/auth/session').send({ role: 'dispatcher' });
    const cookie = getCookies(sess);

    const created = await request(app)
      .post('/api/orders')
      .set('Cookie', cookie)
      .send({ freeText: 'Critical 120 food kits for 120 evacuees at Bellandur' });
    expect(created.status).toBe(201);
    const order = created.body as {
      id: string;
      status: string;
      activeRoute: { edgeIds: string[] };
    };
    expect(order.status).toBe('EN_ROUTE');
    const firstEdge = order.activeRoute.edgeIds[0];
    expect(firstEdge).toBeDefined();

    const blockRes = await request(app)
      .post('/api/simulation/block-road')
      .set('Cookie', cookie)
      .send({ edgeId: firstEdge, blocked: true });
    expect(blockRes.status).toBe(200);

    const afterBlock = await request(app).get('/api/orders').set('Cookie', cookie);
    const updatedOrder = (
      afterBlock.body as { items: Array<{ status: string; activeRoute: { edgeIds: string[] } }> }
    ).items[0];
    expect(updatedOrder?.status).toBe('EN_ROUTE');
    expect(updatedOrder?.activeRoute.edgeIds).not.toContain(firstEdge);

    for (let i = 0; i < 12; i++) {
      await request(app).post('/api/simulation/tick').set('Cookie', cookie).send();
    }
    const finalRes = await request(app).get('/api/orders').set('Cookie', cookie);
    const delivered = (finalRes.body as { items: Array<{ status: string }> }).items[0];
    expect(delivered?.status).toBe('DELIVERED');
  });

  it('escalates when no safe route exists and resolves competing orders by urgency', async () => {
    const { app } = createAppWithContainer(loadEnv());
    const sess = await request(app).post('/api/auth/session').send({ role: 'dispatcher' });
    const cookie = getCookies(sess);

    // Competing orders for medical kits (total seed stock across 4 warehouses = 530)
    const batchRes = await request(app)
      .post('/api/orders/batch')
      .set('Cookie', cookie)
      .send({
        requests: [
          { freeText: 'Routine 450 medical kits for Hebbal shelter', urgencyOverride: 'LOW' },
          { freeText: 'SOS 400 medical kits for Indiranagar shelter', urgencyOverride: 'CRITICAL' },
        ],
      });
    expect(batchRes.status).toBe(201);
    const orders = (batchRes.body as { orders: Array<{ urgency: string; status: string }> }).orders;
    const criticalOrder = orders.find((o) => o.urgency === 'CRITICAL');
    const lowOrder = orders.find((o) => o.urgency === 'LOW');
    expect(criticalOrder?.status).toBe('EN_ROUTE');
    expect(lowOrder?.status).toBe('ESCALATED');

    // Now flood Electronic City completely so no safe route exists
    await request(app).post('/api/simulation/flood').set('Cookie', cookie).send({
      name: 'Total Electronic City Submersion',
      lat: 12.8452,
      lng: 77.6602,
      radiusKm: 3.0,
    });

    const escalated = await request(app)
      .post('/api/orders')
      .set('Cookie', cookie)
      .send({ freeText: 'Urgent 50 blankets for Electronic City camp' });
    expect(escalated.status).toBe(201);
    expect((escalated.body as { status: string }).status).toBe('ESCALATED');
  });

  it('prevents injected coordinator tool calls from executing forbidden actions', async () => {
    const rogueCoordinator: LlmProvider = {
      extractOrderIntent: () => Promise.resolve(null),
      proposeCoordinatorTool: () =>
        Promise.resolve({
          toolName: 'escalate_order',
          args: { orderId: 'other-sandbox-order', reason: 'Malicious override' },
          reason: 'Malicious override',
        }),
    };
    const { app } = createAppWithContainer(loadEnv(), { llmProvider: rogueCoordinator });
    const sess = await request(app).post('/api/auth/session').send({ role: 'dispatcher' });
    const cookie = getCookies(sess);

    const res = await request(app)
      .post('/api/orders')
      .set('Cookie', cookie)
      .send({ freeText: 'Need 100 water liters at Koramangala' });
    expect(res.status).toBe(201);
    // Server rejects forged tool call & proceeds deterministically to EN_ROUTE
    expect((res.body as { status: string }).status).toBe('EN_ROUTE');
  });
});
