import { Type, type FunctionDeclaration } from '@google/genai';

export const COORDINATOR_TOOLS: FunctionDeclaration[] = [
  {
    name: 'check_weather',
    description: 'Assess current Bengaluru weather and active flood hazard zones.',
    parameters: {
      type: Type.OBJECT,
      properties: { reason: { type: Type.STRING } },
      required: ['reason'],
    },
  },
  {
    name: 'reserve_inventory',
    description: 'Reserve requested relief supplies atomically across warehouses.',
    parameters: {
      type: Type.OBJECT,
      properties: { orderId: { type: Type.STRING }, reason: { type: Type.STRING } },
      required: ['orderId', 'reason'],
    },
  },
  {
    name: 'assign_vehicle',
    description: 'Pick and assign the nearest suitable available fleet vehicle.',
    parameters: {
      type: Type.OBJECT,
      properties: { orderId: { type: Type.STRING }, reason: { type: Type.STRING } },
      required: ['orderId', 'reason'],
    },
  },
  {
    name: 'compute_safe_route',
    description: 'Compute shortest safe delivery route avoiding active hazard zones.',
    parameters: {
      type: Type.OBJECT,
      properties: { orderId: { type: Type.STRING }, reason: { type: Type.STRING } },
      required: ['orderId', 'reason'],
    },
  },
  {
    name: 'dispatch_vehicle',
    description: 'Mark vehicle and order EN_ROUTE once stock, vehicle, and safe route are ready.',
    parameters: {
      type: Type.OBJECT,
      properties: { orderId: { type: Type.STRING }, reason: { type: Type.STRING } },
      required: ['orderId', 'reason'],
    },
  },
  {
    name: 'escalate_order',
    description: 'Escalate order when no safe route, stock, or vehicle is available.',
    parameters: {
      type: Type.OBJECT,
      properties: { orderId: { type: Type.STRING }, reason: { type: Type.STRING } },
      required: ['orderId', 'reason'],
    },
  },
];
