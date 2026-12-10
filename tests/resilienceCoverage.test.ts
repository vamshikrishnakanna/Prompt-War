import type { Response } from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { WeatherAgent } from '../src/server/agents/weatherAgent.js';
import { createAppWithContainer } from '../src/server/app.js';
import { loadEnv } from '../src/server/config/env.js';
import {
  OpenMeteoWeatherProvider,
  type WeatherProvider,
} from '../src/server/providers/weatherProvider.js';
import { createInMemoryRepositories } from '../src/server/repositories/inMemoryRepositories.js';

function getCookies(res: request.Response): string[] {
  const raw = res.headers['set-cookie'];
  return Array.isArray(raw) ? raw : raw ? [raw] : [];
}

describe('Resilience, Caching, SSE Idle Pause & Breakdown Replanning', () => {
  it('replans when an assigned vehicle breaks down and resets sandbox cleanly', async () => {
    const { app } = createAppWithContainer(loadEnv());
    const sess = await request(app).post('/api/auth/session').send({ role: 'dispatcher' });
    const cookie = getCookies(sess);

    const created = await request(app)
      .post('/api/orders')
      .set('Cookie', cookie)
      .send({ freeText: 'Critical 100 water liters at Koramangala stadium' });
    expect(created.status).toBe(201);
    const order = created.body as { assignedVehicleId: string; id: string };
    expect(order.assignedVehicleId).toBeTruthy();

    const brk = await request(app)
      .post('/api/simulation/breakdown')
      .set('Cookie', cookie)
      .send({ vehicleId: order.assignedVehicleId });
    expect(brk.status).toBe(200);

    const ordersRes = await request(app).get('/api/orders').set('Cookie', cookie);
    const updated = (
      ordersRes.body as { items: Array<{ assignedVehicleId: string; status: string }> }
    ).items[0];
    expect(updated?.status).toBe('EN_ROUTE');
    expect(updated?.assignedVehicleId).not.toBe(order.assignedVehicleId);

    const reset = await request(app).post('/api/simulation/reset').set('Cookie', cookie).send({});
    expect(reset.status).toBe(200);
    const afterReset = await request(app).get('/api/orders').set('Cookie', cookie);
    expect((afterReset.body as { items: unknown[] }).items).toHaveLength(0);
  });

  it('starts simulation loop when SSE client connects and stops when zero listeners remain', () => {
    const { container } = createAppWithContainer(loadEnv());
    expect(container.simulationService.isRunning()).toBe(false);

    const writeSpy = vi.fn();
    const fakeRes = {
      write: writeSpy,
    } as unknown as Response;

    const unsub = container.eventBus.subscribe('c1', 'sb-idle', fakeRes);
    expect(container.simulationService.isRunning()).toBe(true);
    container.eventBus.emitUpdate('sb-idle');
    expect(writeSpy).toHaveBeenCalled();

    unsub();
    expect(container.simulationService.isRunning()).toBe(false);
  });

  it('caches Open-Meteo responses and falls back cleanly on malformed API payloads', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            current: {
              temperature_2m: 26.1,
              precipitation: 12.4,
              rain: 12.0,
              wind_speed_10m: 22.0,
              weather_code: 95,
            },
            hourly: { precipitation: [10, 8, 7] },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const provider = new OpenMeteoWeatherProvider('https://api.open-meteo.com/v1');
    const first = await provider.getBengaluruWeather();
    const second = await provider.getBengaluruWeather();
    expect(first.source).toBe('OPEN_METEO');
    expect(first.floodRiskLevel).toBe('HIGH');
    expect(second).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('invalid-json', { status: 500 }))),
    );
    const freshProvider = new OpenMeteoWeatherProvider('https://api.open-meteo.com/v1');
    const fallback = await freshProvider.getBengaluruWeather();
    expect(fallback.source).toBe('FAKE_OFFLINE');

    vi.unstubAllGlobals();
  });

  it('creates weather hazard zone automatically on HIGH flood risk', async () => {
    const repos = createInMemoryRepositories();
    const highWeather: WeatherProvider = {
      getBengaluruWeather: () =>
        Promise.resolve({
          locationName: 'Bengaluru',
          temperatureC: 23,
          precipitationMm: 14,
          rainMm: 14,
          windKmh: 28,
          forecastNext3HoursMm: 30,
          conditionLabel: 'Thunderstorm',
          floodRiskLevel: 'HIGH',
          source: 'FAKE_OFFLINE',
          fetchedAt: new Date().toISOString(),
          cachedUntil: new Date().toISOString(),
        }),
    };
    const agent = new WeatherAgent(highWeather, repos.hazards);
    const assessment = await agent.assessConditions('sb-high');
    expect(assessment.activeHazards.some((h) => h.id === 'hz-weather-silkboard')).toBe(true);
  });
});
