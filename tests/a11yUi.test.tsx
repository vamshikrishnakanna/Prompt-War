// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import axe from 'axe-core';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../src/client/App.js';
import type { DashboardState, SessionResponse } from '../src/shared/api.js';

vi.mock('../src/client/components/BengaluruMap.js', () => ({
  default: () => (
    <div role="region" aria-label="Mocked map view">
      Map placeholder
    </div>
  ),
}));

const MOCK_SESSION: SessionResponse = {
  sessionId: 'sess-a11y',
  sandboxId: 'sb-a11y',
  role: 'dispatcher',
  label: 'Guest Dispatcher',
  expiresAt: new Date(Date.now() + 3600_000).toISOString(),
};

const MOCK_DASHBOARD: DashboardState = {
  sandboxId: 'sb-a11y',
  role: 'dispatcher',
  weather: {
    locationName: 'Bengaluru Urban Basin',
    temperatureC: 24.5,
    precipitationMm: 5.2,
    rainMm: 5.0,
    windKmh: 16.0,
    forecastNext3HoursMm: 14.0,
    conditionLabel: 'Moderate monsoon showers',
    floodRiskLevel: 'MODERATE',
    source: 'FAKE_OFFLINE',
    fetchedAt: new Date().toISOString(),
    cachedUntil: new Date(Date.now() + 300_000).toISOString(),
  },
  warehouses: [
    {
      id: 'wh-1',
      name: 'Peenya Industrial Reserve',
      area: 'West Bengaluru',
      nodeId: 'n-peenya',
      coord: { lat: 13.0285, lng: 77.5197 },
      stock: { water_liters: 900, food_kits: 350, medical_kits: 120, blankets: 260 },
    },
  ],
  shelters: [
    {
      id: 'sh-1',
      name: 'Koramangala Indoor Stadium',
      area: 'Koramangala',
      nodeId: 'n-koramangala',
      coord: { lat: 12.9352, lng: 77.6245 },
      capacity: 400,
      currentOccupants: 210,
    },
  ],
  vehicles: [
    {
      id: 'veh-1',
      name: 'Garuda-01',
      type: 'Heavy Relief Truck',
      capacityUnits: 600,
      status: 'AVAILABLE',
      currentNodeId: 'n-peenya',
      coord: { lat: 13.0285, lng: 77.5197 },
      assignedOrderId: null,
      routeProgressIndex: 0,
    },
  ],
  hazards: [
    {
      id: 'hz-1',
      name: 'Varthur Lake Overflow Watch',
      center: { lat: 12.9415, lng: 77.741 },
      radiusKm: 0.9,
      severity: 'WATCH',
      source: 'WEATHER',
      active: true,
      createdAt: new Date().toISOString(),
    },
  ],
  roadNodes: [
    { id: 'n-peenya', label: 'Peenya', coord: { lat: 13.0285, lng: 77.5197 } },
    { id: 'n-koramangala', label: 'Koramangala', coord: { lat: 12.9352, lng: 77.6245 } },
  ],
  roadEdges: [
    {
      id: 'e-1',
      from: 'n-peenya',
      to: 'n-koramangala',
      name: 'Outer Ring Connector',
      distanceKm: 14.2,
      travelMinutes: 26,
      blocked: false,
    },
  ],
  orders: [],
  totalOrders: 0,
  feed: [
    {
      id: 'msg-1',
      sandboxId: 'sb-a11y',
      orderId: null,
      agent: 'SYSTEM',
      kind: 'INFO',
      decisionSource: 'CODE',
      summary: 'Sandbox ready',
      reason: 'Seeded Bengaluru relief assets.',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'msg-2',
      sandboxId: 'sb-a11y',
      orderId: 'ord-1',
      agent: 'COORDINATOR',
      kind: 'DECISION',
      decisionSource: 'GEMINI',
      summary: 'Order dispatched',
      reason: 'Gemini validated dispatch.',
      createdAt: new Date().toISOString(),
    },
    {
      id: 'msg-3',
      sandboxId: 'sb-a11y',
      orderId: 'ord-2',
      agent: 'INTAKE',
      kind: 'DECISION',
      decisionSource: 'RULE_FALLBACK',
      summary: 'Parsed order',
      reason: 'Rule-based parser fallback.',
      createdAt: new Date().toISOString(),
    },
  ],
  simulationRunning: false,
};

describe('Dashboard Accessibility (WCAG 2.2 AA / axe-core)', () => {
  it('renders full dashboard with zero axe accessibility violations and working tabs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: string | URL | Request) => {
        const url =
          typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        if (url.includes('/api/auth/session')) {
          return Promise.resolve(
            new Response(JSON.stringify(MOCK_SESSION), {
              status: 200,
              headers: { 'Content-Type': 'application/json' },
            }),
          );
        }
        return Promise.resolve(
          new Response(JSON.stringify(MOCK_DASHBOARD), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      }),
    );

    const { container } = render(<App />);
    await waitFor(() => {
      expect(screen.getByText('Relief Orders & Autonomous Dispatch')).toBeInTheDocument();
    });

    const results = await axe.run(container, {
      rules: {
        region: { enabled: true },
        'color-contrast': { enabled: false },
      },
    });
    expect(results.violations).toEqual([]);

    const fleetTab = screen.getByRole('tab', { name: /Fleet/i });
    fireEvent.click(fleetTab);
    expect(screen.getByText('Garuda-01')).toBeInTheDocument();
    expect(screen.getByText('Gemini')).toBeInTheDocument();
    expect(screen.getByText('Rule fallback')).toBeInTheDocument();

    vi.unstubAllGlobals();
  });
});
