import { describe, expect, it } from 'vitest';
import { FleetAgent } from '../src/server/agents/fleetAgent.js';
import { InventoryAgent } from '../src/server/agents/inventoryAgent.js';
import { createSessionToken, verifySessionToken } from '../src/server/auth/session.js';
import { createInMemoryRepositories } from '../src/server/repositories/inMemoryRepositories.js';
import { assertValidTransition, canTransition } from '../src/server/services/stateMachine.js';

describe('State machine', () => {
  it('allows valid order lifecycle transitions and rejects illegal ones', () => {
    expect(canTransition('REQUESTED', 'RESERVED')).toBe(true);
    expect(canTransition('EN_ROUTE', 'DELIVERED')).toBe(true);
    expect(canTransition('EN_ROUTE', 'REROUTING')).toBe(true);
    expect(() => {
      assertValidTransition('REQUESTED', 'DELIVERED');
    }).toThrow(/Illegal order state transition/);
    expect(() => {
      assertValidTransition('DELIVERED', 'EN_ROUTE');
    }).toThrow(/Illegal order state transition/);
  });
});

describe('InventoryAgent', () => {
  it('splits large orders across multiple warehouses atomically', async () => {
    const repos = createInMemoryRepositories();
    const agent = new InventoryAgent(repos.inventory);

    const res = await agent.reserveForOrder('sb-1', [{ item: 'water_liters', quantity: 1400 }]);
    expect(res.ok).toBe(true);
    expect(res.splitAcrossWarehouses).toBe(true);
    expect(res.allocations.length).toBeGreaterThan(1);

    const totalReserved = res.allocations.reduce((acc, a) => acc + a.quantity, 0);
    expect(totalReserved).toBe(1400);
  });

  it('rejects reservation without partial mutation when stock is insufficient', async () => {
    const repos = createInMemoryRepositories();
    const agent = new InventoryAgent(repos.inventory);
    const before = await repos.inventory.listWarehouses('sb-1');

    const res = await agent.reserveForOrder('sb-1', [{ item: 'medical_kits', quantity: 9999 }]);
    expect(res.ok).toBe(false);

    const after = await repos.inventory.listWarehouses('sb-1');
    expect(after).toEqual(before);
  });
});

describe('FleetAgent', () => {
  it('picks nearest available vehicle with sufficient capacity', async () => {
    const repos = createInMemoryRepositories();
    const agent = new FleetAgent(repos.fleet);

    const res = await agent.selectAndAssignVehicle(
      'sb-1',
      'ord-1',
      [{ item: 'food_kits', quantity: 200 }],
      { lat: 12.9698, lng: 77.7499 },
    );

    expect(res.ok).toBe(true);
    expect(res.vehicle?.id).toBe('veh-3');
    expect(res.vehicle?.status).toBe('ASSIGNED');
  });
});

describe('Signed guest session tokens', () => {
  it('verifies valid tokens and rejects tampered tokens', () => {
    const secret = 'test-secret-with-enough-length-32chars';
    const token = createSessionToken(
      { sessionId: 's1', sandboxId: 'sb1', role: 'dispatcher', label: 'Guest' },
      secret,
    );

    const verified = verifySessionToken(token, secret);
    expect(verified?.sandboxId).toBe('sb1');
    expect(verified?.role).toBe('dispatcher');

    const tampered = `${token.slice(0, -2)}xx`;
    expect(verifySessionToken(tampered, secret)).toBeNull();
  });
});
