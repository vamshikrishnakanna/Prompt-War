import type { Coord, OrderItemRequest, Vehicle } from '../../shared/domain.js';
import type { FleetRepository } from '../repositories/interfaces.js';
import { haversineKm } from '../services/geo.js';

export interface FleetAssignmentResult {
  ok: boolean;
  vehicle: Vehicle | null;
  reason: string;
}

export function computeRequiredLoadUnits(items: OrderItemRequest[]): number {
  return items.reduce((sum, entry) => {
    const weight = entry.item === 'water_liters' ? 0.5 : 1;
    return sum + Math.ceil(entry.quantity * weight);
  }, 0);
}

export class FleetAgent {
  constructor(private readonly repo: FleetRepository) {}

  async selectAndAssignVehicle(
    sandboxId: string,
    orderId: string,
    items: OrderItemRequest[],
    pickupCoord: Coord,
  ): Promise<FleetAssignmentResult> {
    const vehicles = await this.repo.listVehicles(sandboxId);
    const requiredUnits = computeRequiredLoadUnits(items);
    const candidates = vehicles.filter(
      (v) => v.status === 'AVAILABLE' && v.capacityUnits >= requiredUnits,
    );

    if (candidates.length === 0) {
      const availableCount = vehicles.filter((v) => v.status === 'AVAILABLE').length;
      return {
        ok: false,
        vehicle: null,
        reason:
          availableCount === 0
            ? 'No vehicles are currently available in fleet.'
            : `No available vehicle has capacity >= ${requiredUnits} load units.`,
      };
    }

    const scored = candidates
      .map((v) => ({
        vehicle: v,
        distKm: haversineKm(v.coord, pickupCoord),
        slack: v.capacityUnits - requiredUnits,
      }))
      .sort((a, b) => a.distKm - b.distKm || a.slack - b.slack);

    const best = scored[0];
    if (!best) {
      return { ok: false, vehicle: null, reason: 'Unable to select vehicle.' };
    }

    const updated: Vehicle = {
      ...best.vehicle,
      status: 'ASSIGNED',
      assignedOrderId: orderId,
      routeProgressIndex: 0,
    };
    await this.repo.saveVehicle(sandboxId, updated);

    return {
      ok: true,
      vehicle: updated,
      reason: `Assigned ${updated.name} (${updated.type}, capacity ${updated.capacityUnits}) ${best.distKm.toFixed(1)} km from pickup.`,
    };
  }

  async markVehicleEnRoute(sandboxId: string, vehicleId: string): Promise<Vehicle | null> {
    const vehicle = await this.repo.getVehicle(sandboxId, vehicleId);
    if (!vehicle) return null;
    const updated: Vehicle = { ...vehicle, status: 'EN_ROUTE' };
    await this.repo.saveVehicle(sandboxId, updated);
    return updated;
  }

  async releaseVehicle(
    sandboxId: string,
    vehicleId: string,
    brokenDown = false,
  ): Promise<Vehicle | null> {
    const vehicle = await this.repo.getVehicle(sandboxId, vehicleId);
    if (!vehicle) return null;
    const updated: Vehicle = {
      ...vehicle,
      status: brokenDown ? 'BROKEN_DOWN' : 'AVAILABLE',
      assignedOrderId: null,
      routeProgressIndex: 0,
    };
    await this.repo.saveVehicle(sandboxId, updated);
    return updated;
  }
}
