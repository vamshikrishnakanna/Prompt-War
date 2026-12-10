import type { OrderStatus } from '../../shared/domain.js';
import { AppError } from '../middleware/errorHandler.js';

const ALLOWED_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  REQUESTED: ['RESERVED', 'ESCALATED'],
  RESERVED: ['ASSIGNED', 'ESCALATED'],
  ASSIGNED: ['EN_ROUTE', 'REROUTING', 'ESCALATED'],
  EN_ROUTE: ['DELIVERED', 'REROUTING', 'ESCALATED'],
  REROUTING: ['ASSIGNED', 'EN_ROUTE', 'ESCALATED'],
  DELIVERED: [],
  ESCALATED: ['REROUTING'],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function assertValidTransition(from: OrderStatus, to: OrderStatus): void {
  if (!canTransition(from, to)) {
    throw new AppError(
      409,
      'INVALID_STATE_TRANSITION',
      `Illegal order state transition from ${from} to ${to}.`,
    );
  }
}
