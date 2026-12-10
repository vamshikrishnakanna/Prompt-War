import crypto from 'node:crypto';
import type { HazardZone, ReliefOrder } from '../../shared/domain.js';
import type { CoordinatorAgent } from '../agents/coordinatorAgent.js';
import { evaluatePathSafety } from '../agents/graphSolver.js';
import type { SandboxRepositories } from '../repositories/interfaces.js';
import type { SandboxEventBus } from './eventBus.js';
import { assertValidTransition } from './stateMachine.js';

export async function postBoardMessage(
  repos: SandboxRepositories,
  eventBus: SandboxEventBus,
  sandboxId: string,
  agent: 'WEATHER' | 'FLEET' | 'COORDINATOR' | 'SYSTEM',
  summary: string,
  reason: string,
  orderId: string | null = null,
): Promise<void> {
  const msg = {
    id: `msg-${crypto.randomUUID().slice(0, 8)}`,
    sandboxId,
    orderId,
    agent,
    kind: 'INFO' as const,
    decisionSource: 'CODE' as const,
    summary,
    reason,
    createdAt: new Date().toISOString(),
  };
  await repos.board.appendMessage(sandboxId, msg);
  eventBus.emitUpdate(sandboxId, msg);
}

export async function advanceVehicleOnOrder(
  repos: SandboxRepositories,
  eventBus: SandboxEventBus,
  sandboxId: string,
  order: ReliefOrder,
): Promise<void> {
  if (!order.assignedVehicleId || !order.activeRoute) return;
  const vehicle = await repos.fleet.getVehicle(sandboxId, order.assignedVehicleId);
  if (!vehicle || vehicle.status !== 'EN_ROUTE') return;

  const waypoints = order.activeRoute.waypoints;
  const nextIdx = vehicle.routeProgressIndex + 1;
  if (nextIdx >= waypoints.length - 1) {
    const destNodeId = order.activeRoute.nodeIds.at(-1) ?? vehicle.currentNodeId;
    const destCoord = waypoints.at(-1) ?? vehicle.coord;
    assertValidTransition(order.status, 'DELIVERED');
    await repos.fleet.saveVehicle(sandboxId, {
      ...vehicle,
      status: 'AVAILABLE',
      assignedOrderId: null,
      currentNodeId: destNodeId,
      coord: destCoord,
      routeProgressIndex: 0,
    });
    await repos.orders.saveOrder(sandboxId, {
      ...order,
      status: 'DELIVERED',
      statusReason: `Delivered safely by ${vehicle.name} (simulated movement).`,
      updatedAt: new Date().toISOString(),
    });
    await postBoardMessage(
      repos,
      eventBus,
      sandboxId,
      'COORDINATOR',
      `Order ${order.id} delivered`,
      `${vehicle.name} reached ${order.shelterName}.`,
      order.id,
    );
    eventBus.emitUpdate(sandboxId);
    return;
  }

  const nextCoord = waypoints[nextIdx];
  const nextNodeId = order.activeRoute.nodeIds[nextIdx] ?? vehicle.currentNodeId;
  if (!nextCoord) return;
  await repos.fleet.saveVehicle(sandboxId, {
    ...vehicle,
    currentNodeId: nextNodeId,
    coord: nextCoord,
    routeProgressIndex: nextIdx,
  });
  eventBus.emitUpdate(sandboxId);
}

export async function replanOrdersForHazard(
  repos: SandboxRepositories,
  coordinator: CoordinatorAgent,
  sandboxId: string,
  hazard: HazardZone,
): Promise<void> {
  const [nodes, orders] = await Promise.all([
    repos.hazards.listNodes(sandboxId),
    repos.orders.listAllOrders(sandboxId),
  ]);
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  for (const order of orders) {
    if (!order.activeRoute || !['ASSIGNED', 'EN_ROUTE'].includes(order.status)) continue;
    const check = evaluatePathSafety(
      {
        nodeIds: order.activeRoute.nodeIds,
        edgeIds: order.activeRoute.edgeIds,
        totalDistanceKm: order.activeRoute.totalDistanceKm,
        estimatedMinutes: order.activeRoute.estimatedMinutes,
      },
      nodeMap,
      [hazard],
    );
    if (!check.safe) {
      await coordinator.replanOrder(
        sandboxId,
        order.id,
        `Route intersects new hazard: ${hazard.name}.`,
      );
    }
  }
}
