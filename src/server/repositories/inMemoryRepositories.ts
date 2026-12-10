import type { OrderAllocation, OrderItemRequest, Warehouse } from '../../shared/domain.js';
import { InMemorySandboxStore } from './inMemorySandboxStore.js';
import type {
  FleetRepository,
  HazardRepository,
  IncidentBoardRepository,
  InventoryRepository,
  OrderRepository,
  SandboxLifecycle,
  SandboxRepositories,
} from './interfaces.js';

function clone<T>(value: T): T {
  return structuredClone(value);
}

function reserveItemsFromWarehouses(
  warehouses: Warehouse[],
  items: OrderItemRequest[],
): { ok: true; allocations: OrderAllocation[] } | { ok: false; reason: string } {
  const draftStock = warehouses.map((wh) => ({ wh, stock: { ...wh.stock } }));
  const allocations: OrderAllocation[] = [];

  for (const req of items) {
    let remaining = req.quantity;
    const sorted = [...draftStock].sort((a, b) => b.stock[req.item] - a.stock[req.item]);
    for (const entry of sorted) {
      if (remaining <= 0) break;
      const available = entry.stock[req.item];
      if (available <= 0) continue;
      const take = Math.min(available, remaining);
      entry.stock[req.item] = available - take;
      remaining -= take;
      allocations.push({
        warehouseId: entry.wh.id,
        warehouseName: entry.wh.name,
        item: req.item,
        quantity: take,
      });
    }
    if (remaining > 0) {
      return {
        ok: false,
        reason: `Insufficient stock for ${req.item}: short by ${remaining} units across all depots.`,
      };
    }
  }

  for (const entry of draftStock) {
    entry.wh.stock = entry.stock;
  }
  return { ok: true, allocations };
}

export function createInMemoryRepositories(
  store = new InMemorySandboxStore(),
): SandboxRepositories {
  const inventory: InventoryRepository = {
    listWarehouses(sandboxId) {
      return Promise.resolve(clone(store.getOrCreate(sandboxId).warehouses));
    },
    listShelters(sandboxId) {
      return Promise.resolve(clone(store.getOrCreate(sandboxId).shelters));
    },
    reserveStockAtomic(sandboxId, items) {
      return store.withLock(sandboxId, () => {
        const state = store.getOrCreate(sandboxId);
        return Promise.resolve(reserveItemsFromWarehouses(state.warehouses, items));
      });
    },
    async releaseAllocations(sandboxId, allocations) {
      await store.withLock(sandboxId, () => {
        const state = store.getOrCreate(sandboxId);
        for (const alloc of allocations) {
          const wh = state.warehouses.find((w) => w.id === alloc.warehouseId);
          if (wh) wh.stock[alloc.item] += alloc.quantity;
        }
        return Promise.resolve();
      });
    },
  };

  const fleet: FleetRepository = {
    listVehicles(sandboxId) {
      return Promise.resolve(clone(store.getOrCreate(sandboxId).vehicles));
    },
    getVehicle(sandboxId, vehicleId) {
      const found = store.getOrCreate(sandboxId).vehicles.find((v) => v.id === vehicleId);
      return Promise.resolve(found ? clone(found) : null);
    },
    saveVehicle(sandboxId, vehicle) {
      const state = store.getOrCreate(sandboxId);
      const idx = state.vehicles.findIndex((v) => v.id === vehicle.id);
      if (idx >= 0) state.vehicles[idx] = clone(vehicle);
      return Promise.resolve();
    },
  };

  const orders: OrderRepository = {
    listOrders(sandboxId, offset = 0, limit = 25) {
      const all = store.getOrCreate(sandboxId).orders;
      return Promise.resolve({
        items: clone(all.slice(offset, offset + limit)),
        total: all.length,
      });
    },
    listAllOrders(sandboxId) {
      return Promise.resolve(clone(store.getOrCreate(sandboxId).orders));
    },
    getOrder(sandboxId, orderId) {
      const found = store.getOrCreate(sandboxId).orders.find((o) => o.id === orderId);
      return Promise.resolve(found ? clone(found) : null);
    },
    saveOrder(sandboxId, order) {
      const state = store.getOrCreate(sandboxId);
      const idx = state.orders.findIndex((o) => o.id === order.id);
      if (idx >= 0) state.orders[idx] = clone(order);
      else state.orders.unshift(clone(order));
      return Promise.resolve();
    },
  };

  const hazards: HazardRepository = {
    listHazards(sandboxId) {
      return Promise.resolve(clone(store.getOrCreate(sandboxId).hazards));
    },
    upsertHazard(sandboxId, hazard) {
      const state = store.getOrCreate(sandboxId);
      const idx = state.hazards.findIndex((h) => h.id === hazard.id);
      if (idx >= 0) state.hazards[idx] = clone(hazard);
      else state.hazards.push(clone(hazard));
      return Promise.resolve();
    },
    listNodes(sandboxId) {
      return Promise.resolve(clone(store.getOrCreate(sandboxId).nodes));
    },
    listEdges(sandboxId) {
      return Promise.resolve(clone(store.getOrCreate(sandboxId).edges));
    },
    setEdgeBlocked(sandboxId, edgeId, blocked) {
      const edge = store.getOrCreate(sandboxId).edges.find((e) => e.id === edgeId);
      if (!edge) return Promise.resolve(null);
      edge.blocked = blocked;
      return Promise.resolve(clone(edge));
    },
  };

  const board: IncidentBoardRepository = {
    listMessages(sandboxId, limit = 60) {
      return Promise.resolve(clone(store.getOrCreate(sandboxId).board.slice(0, limit)));
    },
    appendMessage(sandboxId, message) {
      const state = store.getOrCreate(sandboxId);
      state.board.unshift(clone(message));
      if (state.board.length > 200) state.board.length = 200;
      return Promise.resolve();
    },
  };

  const lifecycle: SandboxLifecycle = {
    resetSandbox(sandboxId) {
      store.reset(sandboxId);
      return Promise.resolve();
    },
    withTransaction(sandboxId, fn) {
      return store.withLock(sandboxId, fn);
    },
    listActiveSandboxIds() {
      return store.listSandboxIds();
    },
  };

  return { inventory, fleet, orders, hazards, board, lifecycle };
}
