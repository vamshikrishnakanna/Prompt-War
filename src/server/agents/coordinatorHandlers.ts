import type { DecisionSource, IncidentMessage, ReliefOrder } from '../../shared/domain.js';
import type { LlmProvider } from '../providers/llmProvider.js';
import type { SandboxRepositories } from '../repositories/interfaces.js';
import { assertValidTransition } from '../services/stateMachine.js';
import { postCoordinatorMessage, saveAndEmitOrder } from './coordinatorBoard.js';
import type { FleetAgent } from './fleetAgent.js';
import type { InventoryAgent } from './inventoryAgent.js';
import type { RoutingAgent } from './routingAgent.js';
import type { WeatherAgent } from './weatherAgent.js';

export interface CoordinatorDeps {
  repos: SandboxRepositories;
  llm: LlmProvider;
  weather: WeatherAgent;
  inventory: InventoryAgent;
  fleet: FleetAgent;
  routing: RoutingAgent;
  emitUpdate: (sandboxId: string, msg?: IncidentMessage) => void;
}

export class CoordinatorStepExecutor {
  constructor(private readonly deps: CoordinatorDeps) {}

  async handleReserve(sandboxId: string, order: ReliefOrder): Promise<ReliefOrder> {
    if (order.allocations.length > 0) return order;
    const inv = await this.deps.inventory.reserveForOrder(sandboxId, order.items);
    if (!inv.ok) return this.escalate(sandboxId, order, inv.reason);
    if (order.status === 'REQUESTED') assertValidTransition(order.status, 'RESERVED');
    const next = await saveAndEmitOrder(this.deps.repos, this.deps.emitUpdate, sandboxId, {
      ...order,
      status: order.status === 'REROUTING' ? 'REROUTING' : 'RESERVED',
      allocations: inv.allocations,
      statusReason: inv.reason,
    });
    await this.post(sandboxId, order.id, 'INVENTORY', 'DECISION', 'Stock reserved', inv.reason);
    return next;
  }

  async handleAssignVehicle(sandboxId: string, order: ReliefOrder): Promise<ReliefOrder> {
    if (order.assignedVehicleId) return order;
    const warehouses = await this.deps.repos.inventory.listWarehouses(sandboxId);
    const wh = warehouses.find((w) => w.id === order.allocations[0]?.warehouseId) ?? warehouses[0];
    if (!wh) return this.escalate(sandboxId, order, 'No warehouse available for pickup.');

    const res = await this.deps.fleet.selectAndAssignVehicle(
      sandboxId,
      order.id,
      order.items,
      wh.coord,
    );
    if (!res.ok || !res.vehicle) {
      await this.deps.inventory.releaseForOrder(sandboxId, order.allocations);
      return this.escalate(sandboxId, { ...order, allocations: [] }, res.reason);
    }
    if (order.status !== 'REROUTING') assertValidTransition(order.status, 'ASSIGNED');
    const next = await saveAndEmitOrder(this.deps.repos, this.deps.emitUpdate, sandboxId, {
      ...order,
      status: order.status === 'REROUTING' ? 'REROUTING' : 'ASSIGNED',
      assignedVehicleId: res.vehicle.id,
      assignedVehicleName: res.vehicle.name,
      statusReason: res.reason,
    });
    await this.post(
      sandboxId,
      order.id,
      'FLEET',
      'DECISION',
      `Assigned ${res.vehicle.name}`,
      res.reason,
    );
    return next;
  }

  async handleComputeRoute(
    sandboxId: string,
    order: ReliefOrder,
    shelterNodeId: string,
  ): Promise<ReliefOrder> {
    const veh = order.assignedVehicleId
      ? await this.deps.repos.fleet.getVehicle(sandboxId, order.assignedVehicleId)
      : null;
    const warehouses = await this.deps.repos.inventory.listWarehouses(sandboxId);
    const origin =
      veh?.currentNodeId ??
      warehouses.find((w) => w.id === order.allocations[0]?.warehouseId)?.nodeId ??
      'n-peenya';
    const routed = await this.deps.routing.findSafeRoute(sandboxId, origin, shelterNodeId);
    if (!routed.ok || !routed.selectedRoute) {
      if (order.assignedVehicleId)
        await this.deps.fleet.releaseVehicle(sandboxId, order.assignedVehicleId);
      await this.deps.inventory.releaseForOrder(sandboxId, order.allocations);
      return this.escalate(
        sandboxId,
        { ...order, assignedVehicleId: null, assignedVehicleName: null, allocations: [] },
        routed.reason,
      );
    }
    if (order.status === 'REROUTING') assertValidTransition(order.status, 'ASSIGNED');
    const next = await saveAndEmitOrder(this.deps.repos, this.deps.emitUpdate, sandboxId, {
      ...order,
      status: order.status === 'REROUTING' ? 'ASSIGNED' : order.status,
      activeRoute: routed.selectedRoute,
      statusReason: routed.reason,
    });
    await this.post(
      sandboxId,
      order.id,
      'ROUTING',
      'DECISION',
      'Safe route selected',
      routed.reason,
    );
    return next;
  }

  async handleDispatch(
    sandboxId: string,
    order: ReliefOrder,
    reason: string,
    source: DecisionSource = 'RULE_FALLBACK',
  ): Promise<ReliefOrder> {
    assertValidTransition(order.status, 'EN_ROUTE');
    if (order.assignedVehicleId)
      await this.deps.fleet.markVehicleEnRoute(sandboxId, order.assignedVehicleId);
    const next = await saveAndEmitOrder(this.deps.repos, this.deps.emitUpdate, sandboxId, {
      ...order,
      status: 'EN_ROUTE',
      statusReason: `Dispatched EN_ROUTE: ${reason}`,
    });
    await this.post(
      sandboxId,
      order.id,
      'COORDINATOR',
      'DECISION',
      'Order dispatched',
      next.statusReason,
      source,
    );
    return next;
  }

  async escalate(
    sandboxId: string,
    order: ReliefOrder,
    reason: string,
    source: DecisionSource = 'CODE',
  ): Promise<ReliefOrder> {
    if (order.status !== 'ESCALATED') assertValidTransition(order.status, 'ESCALATED');
    const next = await saveAndEmitOrder(this.deps.repos, this.deps.emitUpdate, sandboxId, {
      ...order,
      status: 'ESCALATED',
      activeRoute: null,
      statusReason: reason,
    });
    await postCoordinatorMessage(
      this.deps.repos,
      this.deps.emitUpdate,
      sandboxId,
      order.id,
      'COORDINATOR',
      'ESCALATION',
      'Order escalated',
      reason,
      source,
    );
    return next;
  }

  updateOrder(sandboxId: string, order: ReliefOrder): Promise<ReliefOrder> {
    return saveAndEmitOrder(this.deps.repos, this.deps.emitUpdate, sandboxId, order);
  }

  post(
    sandboxId: string,
    orderId: string | null,
    agent: 'WEATHER' | 'INVENTORY' | 'FLEET' | 'ROUTING' | 'COORDINATOR',
    kind: IncidentMessage['kind'],
    summary: string,
    reason: string,
    source: DecisionSource = 'CODE',
  ): Promise<void> {
    return postCoordinatorMessage(
      this.deps.repos,
      this.deps.emitUpdate,
      sandboxId,
      orderId,
      agent,
      kind,
      summary,
      reason,
      source,
    );
  }
}
