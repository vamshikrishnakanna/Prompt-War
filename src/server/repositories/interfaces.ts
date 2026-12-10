import type {
  HazardZone,
  IncidentMessage,
  OrderAllocation,
  OrderItemRequest,
  ReliefOrder,
  RoadEdge,
  RoadNode,
  Shelter,
  Vehicle,
  Warehouse,
} from '../../shared/domain.js';

export interface InventoryRepository {
  listWarehouses(sandboxId: string): Promise<Warehouse[]>;
  listShelters(sandboxId: string): Promise<Shelter[]>;
  reserveStockAtomic(
    sandboxId: string,
    items: OrderItemRequest[],
  ): Promise<{ ok: true; allocations: OrderAllocation[] } | { ok: false; reason: string }>;
  releaseAllocations(sandboxId: string, allocations: OrderAllocation[]): Promise<void>;
}

export interface FleetRepository {
  listVehicles(sandboxId: string): Promise<Vehicle[]>;
  getVehicle(sandboxId: string, vehicleId: string): Promise<Vehicle | null>;
  saveVehicle(sandboxId: string, vehicle: Vehicle): Promise<void>;
}

export interface OrderRepository {
  listOrders(
    sandboxId: string,
    offset?: number,
    limit?: number,
  ): Promise<{ items: ReliefOrder[]; total: number }>;
  listAllOrders(sandboxId: string): Promise<ReliefOrder[]>;
  getOrder(sandboxId: string, orderId: string): Promise<ReliefOrder | null>;
  saveOrder(sandboxId: string, order: ReliefOrder): Promise<void>;
}

export interface HazardRepository {
  listHazards(sandboxId: string): Promise<HazardZone[]>;
  upsertHazard(sandboxId: string, hazard: HazardZone): Promise<void>;
  listNodes(sandboxId: string): Promise<RoadNode[]>;
  listEdges(sandboxId: string): Promise<RoadEdge[]>;
  setEdgeBlocked(sandboxId: string, edgeId: string, blocked: boolean): Promise<RoadEdge | null>;
}

export interface IncidentBoardRepository {
  listMessages(sandboxId: string, limit?: number): Promise<IncidentMessage[]>;
  appendMessage(sandboxId: string, message: IncidentMessage): Promise<void>;
}

export interface SandboxLifecycle {
  resetSandbox(sandboxId: string): Promise<void>;
  withTransaction<T>(sandboxId: string, fn: () => Promise<T>): Promise<T>;
  listActiveSandboxIds(): string[];
}

export interface SandboxRepositories {
  inventory: InventoryRepository;
  fleet: FleetRepository;
  orders: OrderRepository;
  hazards: HazardRepository;
  board: IncidentBoardRepository;
  lifecycle: SandboxLifecycle;
}
