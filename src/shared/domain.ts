import { z } from 'zod';

export const SupplyItemSchema = z.enum(['water_liters', 'food_kits', 'medical_kits', 'blankets']);
export type SupplyItem = z.infer<typeof SupplyItemSchema>;

export const UrgencySchema = z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']);
export type Urgency = z.infer<typeof UrgencySchema>;

export const OrderStatusSchema = z.enum([
  'REQUESTED',
  'RESERVED',
  'ASSIGNED',
  'EN_ROUTE',
  'DELIVERED',
  'REROUTING',
  'ESCALATED',
]);
export type OrderStatus = z.infer<typeof OrderStatusSchema>;

export const RoleSchema = z.enum(['requester', 'dispatcher']);
export type Role = z.infer<typeof RoleSchema>;

export const CoordSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});
export type Coord = z.infer<typeof CoordSchema>;

export const InventoryMapSchema = z.record(SupplyItemSchema, z.number().int().min(0));
export type InventoryMap = z.infer<typeof InventoryMapSchema>;

export const WarehouseSchema = z.object({
  id: z.string(),
  name: z.string(),
  area: z.string(),
  nodeId: z.string(),
  coord: CoordSchema,
  stock: InventoryMapSchema,
});
export type Warehouse = z.infer<typeof WarehouseSchema>;

export const ShelterSchema = z.object({
  id: z.string(),
  name: z.string(),
  area: z.string(),
  nodeId: z.string(),
  coord: CoordSchema,
  capacity: z.number().int().positive(),
  currentOccupants: z.number().int().min(0),
});
export type Shelter = z.infer<typeof ShelterSchema>;

export const VehicleStatusSchema = z.enum(['AVAILABLE', 'ASSIGNED', 'EN_ROUTE', 'BROKEN_DOWN']);
export type VehicleStatus = z.infer<typeof VehicleStatusSchema>;

export const VehicleSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.string(),
  capacityUnits: z.number().int().positive(),
  status: VehicleStatusSchema,
  currentNodeId: z.string(),
  coord: CoordSchema,
  assignedOrderId: z.string().nullable(),
  routeProgressIndex: z.number().int().min(0),
});
export type Vehicle = z.infer<typeof VehicleSchema>;

export const HazardSeveritySchema = z.enum(['WATCH', 'WARNING', 'SEVERE']);
export type HazardSeverity = z.infer<typeof HazardSeveritySchema>;

export const HazardZoneSchema = z.object({
  id: z.string(),
  name: z.string(),
  center: CoordSchema,
  radiusKm: z.number().positive(),
  severity: HazardSeveritySchema,
  source: z.enum(['WEATHER', 'SIMULATION']),
  active: z.boolean(),
  createdAt: z.string(),
});
export type HazardZone = z.infer<typeof HazardZoneSchema>;

export const RoadNodeSchema = z.object({
  id: z.string(),
  label: z.string(),
  coord: CoordSchema,
});
export type RoadNode = z.infer<typeof RoadNodeSchema>;

export const RoadEdgeSchema = z.object({
  id: z.string(),
  from: z.string(),
  to: z.string(),
  name: z.string(),
  distanceKm: z.number().positive(),
  travelMinutes: z.number().positive(),
  blocked: z.boolean(),
});
export type RoadEdge = z.infer<typeof RoadEdgeSchema>;

export const RoutePathSchema = z.object({
  nodeIds: z.array(z.string()),
  edgeIds: z.array(z.string()),
  waypoints: z.array(CoordSchema),
  totalDistanceKm: z.number().nonnegative(),
  estimatedMinutes: z.number().nonnegative(),
  riskScore: z.number().min(0).max(100),
  compositeScore: z.number().nonnegative(),
  safe: z.boolean(),
  rejectedReason: z.string().nullable(),
});
export type RoutePath = z.infer<typeof RoutePathSchema>;

export const OrderItemRequestSchema = z.object({
  item: SupplyItemSchema,
  quantity: z.number().int().positive().max(10_000),
});
export type OrderItemRequest = z.infer<typeof OrderItemRequestSchema>;

export const OrderAllocationSchema = z.object({
  warehouseId: z.string(),
  warehouseName: z.string(),
  item: SupplyItemSchema,
  quantity: z.number().int().positive(),
});
export type OrderAllocation = z.infer<typeof OrderAllocationSchema>;

export const ReliefOrderSchema = z.object({
  id: z.string(),
  sandboxId: z.string(),
  rawText: z.string(),
  shelterId: z.string(),
  shelterName: z.string(),
  items: z.array(OrderItemRequestSchema).min(1),
  peopleAffected: z.number().int().positive().max(50_000),
  urgency: UrgencySchema,
  status: OrderStatusSchema,
  allocations: z.array(OrderAllocationSchema),
  assignedVehicleId: z.string().nullable(),
  assignedVehicleName: z.string().nullable(),
  activeRoute: RoutePathSchema.nullable(),
  statusReason: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ReliefOrder = z.infer<typeof ReliefOrderSchema>;

export const AgentNameSchema = z.enum([
  'INTAKE',
  'WEATHER',
  'INVENTORY',
  'FLEET',
  'ROUTING',
  'COORDINATOR',
  'SYSTEM',
]);
export type AgentName = z.infer<typeof AgentNameSchema>;

export const DecisionSourceSchema = z.enum(['GEMINI', 'RULE_FALLBACK', 'CODE']);
export type DecisionSource = z.infer<typeof DecisionSourceSchema>;

export const IncidentMessageSchema = z.object({
  id: z.string(),
  sandboxId: z.string(),
  orderId: z.string().nullable(),
  agent: AgentNameSchema,
  kind: z.enum(['INFO', 'DECISION', 'WARNING', 'ESCALATION']),
  decisionSource: DecisionSourceSchema.optional(),
  summary: z.string(),
  reason: z.string(),
  createdAt: z.string(),
});
export type IncidentMessage = z.infer<typeof IncidentMessageSchema>;

export const WeatherSnapshotSchema = z.object({
  locationName: z.string(),
  temperatureC: z.number(),
  precipitationMm: z.number().nonnegative(),
  rainMm: z.number().nonnegative(),
  windKmh: z.number().nonnegative(),
  forecastNext3HoursMm: z.number().nonnegative(),
  conditionLabel: z.string(),
  floodRiskLevel: z.enum(['LOW', 'MODERATE', 'HIGH']),
  source: z.enum(['OPEN_METEO', 'FAKE_OFFLINE']),
  fetchedAt: z.string(),
  cachedUntil: z.string(),
});
export type WeatherSnapshot = z.infer<typeof WeatherSnapshotSchema>;
