import crypto from 'node:crypto';
import type {
  AgentName,
  DecisionSource,
  IncidentMessage,
  ReliefOrder,
} from '../../shared/domain.js';
import type { SandboxRepositories } from '../repositories/interfaces.js';

export async function saveAndEmitOrder(
  repos: SandboxRepositories,
  emitUpdate: (sandboxId: string, msg?: IncidentMessage) => void,
  sandboxId: string,
  order: ReliefOrder,
): Promise<ReliefOrder> {
  const stamped = { ...order, updatedAt: new Date().toISOString() };
  await repos.orders.saveOrder(sandboxId, stamped);
  emitUpdate(sandboxId);
  return stamped;
}

export async function postCoordinatorMessage(
  repos: SandboxRepositories,
  emitUpdate: (sandboxId: string, msg?: IncidentMessage) => void,
  sandboxId: string,
  orderId: string | null,
  agent: AgentName,
  kind: IncidentMessage['kind'],
  summary: string,
  reason: string,
  decisionSource: DecisionSource = 'CODE',
): Promise<void> {
  const msg: IncidentMessage = {
    id: `msg-${crypto.randomUUID().slice(0, 8)}`,
    sandboxId,
    orderId,
    agent,
    kind,
    decisionSource,
    summary,
    reason,
    createdAt: new Date().toISOString(),
  };
  await repos.board.appendMessage(sandboxId, msg);
  emitUpdate(sandboxId, msg);
}
