import crypto from 'node:crypto';
import type { SimulationFloodInput } from '../../shared/api.js';
import type { HazardZone } from '../../shared/domain.js';
import type { CoordinatorAgent } from '../agents/coordinatorAgent.js';
import type { FleetAgent } from '../agents/fleetAgent.js';
import type { RoutingAgent } from '../agents/routingAgent.js';
import type { WeatherAgent } from '../agents/weatherAgent.js';
import { AppError } from '../middleware/errorHandler.js';
import type { SandboxRepositories } from '../repositories/interfaces.js';
import type { SandboxEventBus } from './eventBus.js';
import {
  advanceVehicleOnOrder,
  postBoardMessage,
  replanOrdersForHazard,
} from './simulationHelpers.js';

export interface SimulationDeps {
  repos: SandboxRepositories;
  weather: WeatherAgent;
  fleet: FleetAgent;
  routing: RoutingAgent;
  coordinator: CoordinatorAgent;
  eventBus: SandboxEventBus;
}

export class SimulationService {
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly deps: SimulationDeps) {
    this.deps.eventBus.setListenerCountHandler((total) => {
      if (total > 0) this.startLoop();
      else this.stopLoop();
    });
  }

  isRunning(): boolean {
    return this.timer !== null;
  }

  startLoop(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.tickAllActiveSandboxes();
    }, 1800);
    this.timer.unref();
  }

  stopLoop(): void {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
  }

  async tickAllActiveSandboxes(): Promise<void> {
    for (const sandboxId of this.deps.repos.lifecycle.listActiveSandboxIds()) {
      await this.tickSandbox(sandboxId);
    }
  }

  async tickSandbox(sandboxId: string): Promise<void> {
    const orders = await this.deps.repos.orders.listAllOrders(sandboxId);
    const active = orders.filter(
      (o) => o.status === 'EN_ROUTE' && o.activeRoute && o.assignedVehicleId,
    );
    for (const order of active) {
      await advanceVehicleOnOrder(this.deps.repos, this.deps.eventBus, sandboxId, order);
    }
  }

  async triggerFloodScenario(sandboxId: string, input: SimulationFloodInput): Promise<HazardZone> {
    const hazard: HazardZone = {
      id: `hz-sim-${crypto.randomUUID().slice(0, 6)}`,
      name: input.name,
      center: { lat: input.lat, lng: input.lng },
      radiusKm: input.radiusKm,
      severity: input.severity,
      source: 'SIMULATION',
      active: true,
      createdAt: new Date().toISOString(),
    };
    await this.deps.weather.addSimulatedHazard(sandboxId, hazard);
    this.deps.routing.invalidateCache();
    await postBoardMessage(
      this.deps.repos,
      this.deps.eventBus,
      sandboxId,
      'WEATHER',
      `Flood zone created: ${hazard.name}`,
      `${hazard.severity} flood radius ${hazard.radiusKm} km.`,
    );
    await replanOrdersForHazard(this.deps.repos, this.deps.coordinator, sandboxId, hazard);
    this.deps.eventBus.emitUpdate(sandboxId);
    return hazard;
  }

  async triggerRoadBlock(sandboxId: string, edgeId: string, blocked: boolean): Promise<void> {
    const edge = await this.deps.repos.hazards.setEdgeBlocked(sandboxId, edgeId, blocked);
    if (!edge) throw new AppError(404, 'ROAD_NOT_FOUND', `Road segment '${edgeId}' not found.`);
    this.deps.routing.invalidateCache();
    await postBoardMessage(
      this.deps.repos,
      this.deps.eventBus,
      sandboxId,
      'SYSTEM',
      blocked ? `Road blocked: ${edge.name}` : `Road reopened: ${edge.name}`,
      `Corridor ${edge.id} status changed to ${blocked ? 'BLOCKED' : 'OPEN'}.`,
    );
    if (blocked) {
      const orders = await this.deps.repos.orders.listAllOrders(sandboxId);
      for (const order of orders) {
        if (
          order.activeRoute?.edgeIds.includes(edgeId) &&
          ['ASSIGNED', 'EN_ROUTE'].includes(order.status)
        ) {
          await this.deps.coordinator.replanOrder(
            sandboxId,
            order.id,
            `Road ${edge.name} blocked during transit.`,
          );
        }
      }
    }
    this.deps.eventBus.emitUpdate(sandboxId);
  }

  async triggerVehicleBreakdown(sandboxId: string, vehicleId: string): Promise<void> {
    const vehicle = await this.deps.repos.fleet.getVehicle(sandboxId, vehicleId);
    if (!vehicle) throw new AppError(404, 'VEHICLE_NOT_FOUND', `Vehicle '${vehicleId}' not found.`);
    const affectedOrderId = vehicle.assignedOrderId;
    await this.deps.fleet.releaseVehicle(sandboxId, vehicleId, true);
    await postBoardMessage(
      this.deps.repos,
      this.deps.eventBus,
      sandboxId,
      'FLEET',
      `Vehicle breakdown: ${vehicle.name}`,
      `${vehicle.name} marked BROKEN_DOWN.`,
    );
    if (affectedOrderId) {
      await this.deps.coordinator.replanOrder(
        sandboxId,
        affectedOrderId,
        `Assigned vehicle ${vehicle.name} broke down.`,
      );
    }
    this.deps.eventBus.emitUpdate(sandboxId);
  }

  async resetSandbox(sandboxId: string): Promise<void> {
    this.deps.routing.invalidateCache();
    await this.deps.repos.lifecycle.resetSandbox(sandboxId);
    this.deps.eventBus.emitUpdate(sandboxId);
  }
}
