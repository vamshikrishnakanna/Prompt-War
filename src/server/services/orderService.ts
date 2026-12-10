import crypto from 'node:crypto';
import type { DashboardState } from '../../shared/api.js';
import type { ReliefOrder, Role, Urgency } from '../../shared/domain.js';
import type { CoordinatorAgent } from '../agents/coordinatorAgent.js';
import type { IntakeAgent } from '../agents/intakeAgent.js';
import type { WeatherAgent } from '../agents/weatherAgent.js';
import type { SandboxRepositories } from '../repositories/interfaces.js';

export interface OrderServiceDeps {
  repos: SandboxRepositories;
  intake: IntakeAgent;
  weather: WeatherAgent;
  coordinator: CoordinatorAgent;
  emitUpdate: (sandboxId: string) => void;
  isSimulationRunning: () => boolean;
}

export class OrderService {
  constructor(private readonly deps: OrderServiceDeps) {}

  async createAndCoordinateOrder(
    sandboxId: string,
    freeText: string,
    urgencyOverride?: Urgency,
  ): Promise<ReliefOrder> {
    const order = await this.createDraftOrder(sandboxId, freeText, urgencyOverride);
    return this.deps.coordinator.coordinateOrder(sandboxId, order.id);
  }

  async createCompetingOrders(
    sandboxId: string,
    requests: Array<{ freeText: string; urgencyOverride?: Urgency }>,
  ): Promise<ReliefOrder[]> {
    const drafts: ReliefOrder[] = [];
    for (const req of requests) {
      drafts.push(await this.createDraftOrder(sandboxId, req.freeText, req.urgencyOverride));
    }
    return this.deps.coordinator.prioritizeAndCoordinateBatch(
      sandboxId,
      drafts.map((d) => d.id),
    );
  }

  async getDashboardState(
    sandboxId: string,
    role: Role,
    offset = 0,
    limit = 25,
  ): Promise<DashboardState> {
    const [
      weatherAssessment,
      warehouses,
      shelters,
      vehicles,
      hazards,
      roadNodes,
      roadEdges,
      ordersPage,
      feed,
    ] = await Promise.all([
      this.deps.weather.assessConditions(sandboxId),
      this.deps.repos.inventory.listWarehouses(sandboxId),
      this.deps.repos.inventory.listShelters(sandboxId),
      this.deps.repos.fleet.listVehicles(sandboxId),
      this.deps.repos.hazards.listHazards(sandboxId),
      this.deps.repos.hazards.listNodes(sandboxId),
      this.deps.repos.hazards.listEdges(sandboxId),
      this.deps.repos.orders.listOrders(sandboxId, offset, limit),
      this.deps.repos.board.listMessages(sandboxId, 60),
    ]);

    return {
      sandboxId,
      role,
      weather: weatherAssessment.snapshot,
      warehouses,
      shelters,
      vehicles,
      hazards,
      roadNodes,
      roadEdges,
      orders: ordersPage.items,
      totalOrders: ordersPage.total,
      feed,
      simulationRunning: this.deps.isSimulationRunning(),
    };
  }

  private async createDraftOrder(
    sandboxId: string,
    freeText: string,
    urgencyOverride?: Urgency,
  ): Promise<ReliefOrder> {
    const shelters = await this.deps.repos.inventory.listShelters(sandboxId);
    const parsed = await this.deps.intake.parseRequest(freeText, shelters, urgencyOverride);
    const shelter = shelters.find((s) => s.id === parsed.intent.shelterId) ?? shelters[0];
    const now = new Date().toISOString();
    const order: ReliefOrder = {
      id: `ord-${crypto.randomUUID().slice(0, 8)}`,
      sandboxId,
      rawText: freeText.slice(0, 500),
      shelterId: shelter?.id ?? parsed.intent.shelterId,
      shelterName: shelter?.name ?? 'Bengaluru Shelter',
      items: parsed.intent.items,
      peopleAffected: parsed.intent.peopleAffected,
      urgency: parsed.intent.urgency,
      status: 'REQUESTED',
      allocations: [],
      assignedVehicleId: null,
      assignedVehicleName: null,
      activeRoute: null,
      statusReason: parsed.intent.summary,
      createdAt: now,
      updatedAt: now,
    };
    await this.deps.repos.orders.saveOrder(sandboxId, order);
    await this.deps.repos.board.appendMessage(sandboxId, {
      id: `msg-${crypto.randomUUID().slice(0, 8)}`,
      sandboxId,
      orderId: order.id,
      agent: 'INTAKE',
      kind: 'DECISION',
      decisionSource: parsed.usedGemini ? 'GEMINI' : 'RULE_FALLBACK',
      summary: `Parsed order ${order.id} (${order.urgency})`,
      reason: `${parsed.intent.summary} [${parsed.usedGemini ? 'Gemini' : 'Rule-based fallback'}]`,
      createdAt: now,
    });
    this.deps.emitUpdate(sandboxId);
    return order;
  }
}
