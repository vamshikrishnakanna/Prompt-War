import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/server/app.js';
import { loadEnv } from '../src/server/config/env.js';
import { HealthResponseSchema } from '../src/shared/health.js';

describe('GET /health', () => {
  it('returns healthy status matching schema with security headers', async () => {
    const app = createApp(loadEnv());
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['content-security-policy']).toContain("default-src 'self'");
    const parsed = HealthResponseSchema.parse(response.body);
    expect(parsed.status).toBe('ok');
    expect(parsed.service).toBe('relief-swarm');
  });

  it('returns safe 401/404 JSON without stack traces for unknown API routes', async () => {
    const app = createApp(loadEnv());
    const unauth = await request(app).get('/api/does-not-exist');
    expect(unauth.status).toBe(401);

    const sess = await request(app).post('/api/auth/session').send({});
    const cookie = sess.headers['set-cookie'];
    const response = await request(app)
      .get('/api/does-not-exist')
      .set('Cookie', Array.isArray(cookie) ? cookie : []);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Requested resource was not found.',
      },
    });
  });
});
