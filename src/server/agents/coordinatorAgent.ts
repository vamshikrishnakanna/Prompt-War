import { z } from 'zod';
import type { DecisionSource, ReliefOrder, Urgency } from '../../shared/domain.js';
import type { CoordinatorPromptState } from '../providers/llmProvider.js';
import { assertValidTransition } from '../services/stateMachine.js';
import { CoordinatorStepExecutor, type CoordinatorDeps } from './coordinatorHandlers.js';

export type { CoordinatorDeps };
export const MAX_TOOL_CALLS_PER_ORDER = 8;

const OrderToolArgsSchema = z.object({
  orderId: z.string().min(1).optional(),
  reason: z.string().min(1).max(240).optional(),
});

const URGENCY_RANK: Record<Urgency, number> = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };

export class CoordinatorAgent {
  private readonly steps: CoordinatorStepExecutor;

  constructor(private readonly deps: CoordinatorDeps) {
    this.steps = new CoordinatorStepExecutor(deps);
  }

  async coordinateOrder(sandboxId: string, orderId: string): Promise<ReliefOrder> {
    let order = await this.mustGetOrder(sandboxId, orderId);
    let weatherChecked = false;
    const shelterNodeId = await this.getShelterNodeId(sandboxId, order.shelterId);

    for (let step = 1; step <= MAX_TOOL_CALLS_PER_ORDER; step++) {
      if (['EN_ROUTE', 'DELIVERED', 'ESCALATED'].includes(order.status)) break;
      const state: CoordinatorPromptState = {
        orderId: order.id,
        urgency: order.urgency,
        status: order.status,
        shelterNodeId,
        weatherChecked,
        hasAllocations: order.allocations.length > 0,
        hasVehicle: Boolean(order.assignedVehicleId),
        hasSafeRoute: Boolean(order.activeRoute?.safe),
        stepCount: step,
      };
      const proposed = await this.deps.llm.proposeCoordinatorTool(state);
      const picked = this.pickValidatedTool(state, proposed?.toolName, proposed?.args, order.id);
      const reason =
        picked.source === 'GEMINI' && proposed?.reason
          ? proposed.reason
          : 'Rule-based coordinator fallback.';

      if (picked.toolName === 'check_weather') {
        const assessment = await this.deps.weather.assessConditions(sandboxId);
        weatherChecked = true;
        await this.steps.post(
          sandboxId,
          order.id,
          'WEATHER',
          'INFO',
          'Weather check',
          assessment.summary,
          'CODE',
        );
      } else {
        order = await this.runOrderTool(
          sandboxId,
          order,
          picked.toolName,
          reason,
          shelterNodeId,
          picked.source,
        );
      }
    }
    if (!['EN_ROUTE', 'DELIVERED', 'ESCALATED'].includes(order.status)) {
      order = await this.steps.escalate(
        sandboxId,
        order,
        'Exceeded maximum coordinator tool calls.',
      );
    }
    return order;
  }

  async prioritizeAndCoordinateBatch(
    sandboxId: string,
    orderIds: string[],
  ): Promise<ReliefOrder[]> {
    const loaded = await Promise.all(orderIds.map((id) => this.mustGetOrder(sandboxId, id)));
    loaded.sort((a, b) => URGENCY_RANK[b.urgency] - URGENCY_RANK[a.urgency]);
    await this.steps.post(
      sandboxId,
      null,
      'COORDINATOR',
      'DECISION',
      `Prioritized ${loaded.length} competing orders`,
      `Order by urgency: ${loaded.map((o) => `${o.id} (${o.urgency})`).join(' -> ')}`,
      'CODE',
    );
    const results: ReliefOrder[] = [];
    for (const ord of loaded) results.push(await this.coordinateOrder(sandboxId, ord.id));
    return results;
  }

  async replanOrder(
    sandboxId: string,
    orderId: string,
    triggerReason: string,
  ): Promise<ReliefOrder> {
    let order = await this.mustGetOrder(sandboxId, orderId);
    if (order.status === 'DELIVERED' || order.status === 'ESCALATED') return order;
    if (order.status !== 'REROUTING') {
      assertValidTransition(order.status, 'REROUTING');
      order = await this.steps.updateOrder(sandboxId, {
        ...order,
        status: 'REROUTING',
        activeRoute: null,
        statusReason: triggerReason,
      });
      await this.steps.post(
        sandboxId,
        order.id,
        'COORDINATOR',
        'WARNING',
        'Replanning triggered',
        triggerReason,
        'CODE',
      );
    }
    if (order.assignedVehicleId) {
      const veh = await this.deps.repos.fleet.getVehicle(sandboxId, order.assignedVehicleId);
      if (!veh || veh.status === 'BROKEN_DOWN') {
        order = await this.steps.updateOrder(sandboxId, {
          ...order,
          assignedVehicleId: null,
          assignedVehicleName: null,
        });
      }
    }
    return this.coordinateOrder(sandboxId, order.id);
  }

  private async runOrderTool(
    sandboxId: string,
    order: ReliefOrder,
    toolName: string,
    reason: string,
    shelterNodeId: string,
    source: DecisionSource,
  ): Promise<ReliefOrder> {
    if (toolName === 'reserve_inventory') return this.steps.handleReserve(sandboxId, order);
    if (toolName === 'assign_vehicle') return this.steps.handleAssignVehicle(sandboxId, order);
    if (toolName === 'compute_safe_route')
      return this.steps.handleComputeRoute(sandboxId, order, shelterNodeId);
    if (toolName === 'dispatch_vehicle')
      return this.steps.handleDispatch(sandboxId, order, reason, source);
    return this.steps.escalate(sandboxId, order, reason, source);
  }

  private pickValidatedTool(
    state: CoordinatorPromptState,
    proposedTool: string | undefined,
    rawArgs: Record<string, unknown> | undefined,
    expectedOrderId: string,
  ): { toolName: string; source: DecisionSource } {
    const parsed = OrderToolArgsSchema.safeParse(rawArgs ?? {});
    const validArgs =
      parsed.success && (!parsed.data.orderId || parsed.data.orderId === expectedOrderId);
    const expected = !state.weatherChecked
      ? 'check_weather'
      : !state.hasAllocations
        ? 'reserve_inventory'
        : !state.hasVehicle
          ? 'assign_vehicle'
          : !state.hasSafeRoute
            ? 'compute_safe_route'
            : 'dispatch_vehicle';
    if (validArgs && proposedTool === expected) {
      return { toolName: proposedTool, source: 'GEMINI' };
    }
    return { toolName: expected, source: 'RULE_FALLBACK' };
  }

  private async mustGetOrder(sandboxId: string, orderId: string): Promise<ReliefOrder> {
    const order = await this.deps.repos.orders.getOrder(sandboxId, orderId);
    if (!order) throw new Error(`Order ${orderId} not found`);
    return order;
  }

  private async getShelterNodeId(sandboxId: string, shelterId: string): Promise<string> {
    const shelters = await this.deps.repos.inventory.listShelters(sandboxId);
    return shelters.find((s) => s.id === shelterId)?.nodeId ?? 'n-koramangala';
  }
}
