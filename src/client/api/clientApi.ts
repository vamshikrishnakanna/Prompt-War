import {
  DashboardStateSchema,
  SessionResponseSchema,
  type DashboardState,
  type SessionResponse,
} from '../../shared/api.js';
import type { Role, Urgency } from '../../shared/domain.js';

async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(url, {
    ...init,
    credentials: 'same-origin',
    headers,
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new Error(body?.error?.message ?? `Request failed (${res.status})`);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export async function getSession(): Promise<SessionResponse | null> {
  try {
    const data = await apiFetch<unknown>('/api/auth/session');
    return SessionResponseSchema.parse(data);
  } catch {
    return null;
  }
}

export async function createSession(role: Role): Promise<SessionResponse> {
  const data = await apiFetch<unknown>('/api/auth/session', {
    method: 'POST',
    body: JSON.stringify({
      role,
      label: role === 'dispatcher' ? 'Guest Dispatcher' : 'Guest Requester',
    }),
  });
  return SessionResponseSchema.parse(data);
}

export async function fetchDashboard(offset = 0, limit = 25): Promise<DashboardState> {
  const data = await apiFetch<unknown>(`/api/dashboard?offset=${offset}&limit=${limit}`);
  return DashboardStateSchema.parse(data);
}

export async function submitOrder(freeText: string, urgencyOverride?: Urgency): Promise<void> {
  await apiFetch<unknown>('/api/orders', {
    method: 'POST',
    body: JSON.stringify(urgencyOverride ? { freeText, urgencyOverride } : { freeText }),
  });
}

export async function submitCompetingBatch(): Promise<void> {
  await apiFetch<unknown>('/api/orders/batch', {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        { freeText: 'Routine 450 medical kits for Hebbal camp', urgencyOverride: 'LOW' },
        { freeText: 'SOS 400 medical kits for Indiranagar camp', urgencyOverride: 'CRITICAL' },
      ],
    }),
  });
}

export async function triggerFloodScenario(): Promise<void> {
  await apiFetch<unknown>('/api/simulation/flood', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Bellandur-Koramangala Flash Flood',
      lat: 12.931,
      lng: 77.65,
      radiusKm: 2.0,
      severity: 'SEVERE',
    }),
  });
}

export async function triggerBlockRoad(edgeId: string, blocked: boolean): Promise<void> {
  await apiFetch<unknown>('/api/simulation/block-road', {
    method: 'POST',
    body: JSON.stringify({ edgeId, blocked }),
  });
}

export async function triggerVehicleBreakdown(vehicleId: string): Promise<void> {
  await apiFetch<unknown>('/api/simulation/breakdown', {
    method: 'POST',
    body: JSON.stringify({ vehicleId }),
  });
}

export async function resetSandbox(): Promise<void> {
  await apiFetch<unknown>('/api/simulation/reset', { method: 'POST', body: '{}' });
}
