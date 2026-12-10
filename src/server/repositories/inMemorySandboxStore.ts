import type {
  HazardZone,
  IncidentMessage,
  ReliefOrder,
  RoadEdge,
  RoadNode,
  Shelter,
  Vehicle,
  Warehouse,
} from '../../shared/domain.js';
import {
  createSeedHazards,
  createSeedRoadEdges,
  createSeedRoadNodes,
  createSeedShelters,
  createSeedVehicles,
  createSeedWarehouses,
} from '../data/bengaluruSeed.js';

export interface SandboxState {
  id: string;
  lastAccessedAt: number;
  warehouses: Warehouse[];
  shelters: Shelter[];
  vehicles: Vehicle[];
  hazards: HazardZone[];
  nodes: RoadNode[];
  edges: RoadEdge[];
  orders: ReliefOrder[];
  board: IncidentMessage[];
}

const MAX_SANDBOXES = 200;

function buildInitialState(sandboxId: string): SandboxState {
  return {
    id: sandboxId,
    lastAccessedAt: Date.now(),
    warehouses: createSeedWarehouses(),
    shelters: createSeedShelters(),
    vehicles: createSeedVehicles(),
    hazards: createSeedHazards(),
    nodes: createSeedRoadNodes(),
    edges: createSeedRoadEdges(),
    orders: [],
    board: [
      {
        id: `msg-seed-${Date.now()}`,
        sandboxId,
        orderId: null,
        agent: 'SYSTEM',
        kind: 'INFO',
        decisionSource: 'CODE',
        summary: 'Bengaluru flood relief sandbox initialized',
        reason: 'Seeded 4 warehouses, 5 shelters, 5 vehicles, and 15-node road network.',
        createdAt: new Date().toISOString(),
      },
    ],
  };
}

export class InMemorySandboxStore {
  private readonly sandboxes = new Map<string, SandboxState>();
  private readonly locks = new Map<string, Promise<void>>();

  getOrCreate(sandboxId: string): SandboxState {
    const existing = this.sandboxes.get(sandboxId);
    if (existing) {
      existing.lastAccessedAt = Date.now();
      return existing;
    }
    this.evictOldestIfNeeded();
    const created = buildInitialState(sandboxId);
    this.sandboxes.set(sandboxId, created);
    return created;
  }

  reset(sandboxId: string): SandboxState {
    const fresh = buildInitialState(sandboxId);
    this.sandboxes.set(sandboxId, fresh);
    return fresh;
  }

  listSandboxIds(): string[] {
    return Array.from(this.sandboxes.keys());
  }

  async withLock<T>(sandboxId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.locks.get(sandboxId) ?? Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.locks.set(sandboxId, next);
    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (this.locks.get(sandboxId) === next) {
        this.locks.delete(sandboxId);
      }
    }
  }

  private evictOldestIfNeeded(): void {
    if (this.sandboxes.size < MAX_SANDBOXES) {
      return;
    }
    let oldestKey: string | null = null;
    let oldestTime = Infinity;
    for (const [id, state] of this.sandboxes.entries()) {
      if (state.lastAccessedAt < oldestTime) {
        oldestTime = state.lastAccessedAt;
        oldestKey = id;
      }
    }
    if (oldestKey) {
      this.sandboxes.delete(oldestKey);
    }
  }
}
