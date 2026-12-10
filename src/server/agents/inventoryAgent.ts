import type { OrderAllocation, OrderItemRequest, Warehouse } from '../../shared/domain.js';
import type { InventoryRepository } from '../repositories/interfaces.js';

export interface InventoryResult {
  ok: boolean;
  allocations: OrderAllocation[];
  splitAcrossWarehouses: boolean;
  primaryWarehouse: Warehouse | null;
  reason: string;
}

export class InventoryAgent {
  constructor(private readonly repo: InventoryRepository) {}

  async reserveForOrder(sandboxId: string, items: OrderItemRequest[]): Promise<InventoryResult> {
    const reservation = await this.repo.reserveStockAtomic(sandboxId, items);
    if (!reservation.ok) {
      return {
        ok: false,
        allocations: [],
        splitAcrossWarehouses: false,
        primaryWarehouse: null,
        reason: reservation.reason,
      };
    }

    const warehouses = await this.repo.listWarehouses(sandboxId);
    const warehouseIds = new Set(reservation.allocations.map((a) => a.warehouseId));
    const primaryId = reservation.allocations[0]?.warehouseId ?? null;
    const primaryWarehouse = warehouses.find((w) => w.id === primaryId) ?? null;

    const splitCount = warehouseIds.size;
    const summary = reservation.allocations
      .map((a) => `${a.quantity} ${a.item} from ${a.warehouseName}`)
      .join(', ');

    return {
      ok: true,
      allocations: reservation.allocations,
      splitAcrossWarehouses: splitCount > 1,
      primaryWarehouse,
      reason:
        splitCount > 1
          ? `Split stock reservation across ${splitCount} depots: ${summary}.`
          : `Reserved stock from single depot: ${summary}.`,
    };
  }

  async releaseForOrder(sandboxId: string, allocations: OrderAllocation[]): Promise<void> {
    if (allocations.length === 0) return;
    await this.repo.releaseAllocations(sandboxId, allocations);
  }
}
