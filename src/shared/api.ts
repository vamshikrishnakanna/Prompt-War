import { z } from 'zod';
import {
  HazardZoneSchema,
  IncidentMessageSchema,
  ReliefOrderSchema,
  RoadEdgeSchema,
  RoadNodeSchema,
  RoleSchema,
  ShelterSchema,
  UrgencySchema,
  VehicleSchema,
  WarehouseSchema,
  WeatherSnapshotSchema,
} from './domain.js';

export const CreateSessionSchema = z.object({
  role: RoleSchema.default('dispatcher'),
  label: z.string().trim().min(1).max(40).default('Guest Operator'),
});
export type CreateSessionInput = z.infer<typeof CreateSessionSchema>;

export const SessionResponseSchema = z.object({
  sessionId: z.string(),
  sandboxId: z.string(),
  role: RoleSchema,
  label: z.string(),
  expiresAt: z.string(),
});
export type SessionResponse = z.infer<typeof SessionResponseSchema>;

export const CreateOrderRequestSchema = z.object({
  freeText: z.string().trim().min(5).max(500),
  urgencyOverride: UrgencySchema.optional(),
});
export type CreateOrderRequest = z.infer<typeof CreateOrderRequestSchema>;

export const PaginationQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).max(5000).default(0),
});

export const SimulationFloodSchema = z.object({
  name: z.string().trim().min(2).max(80).default('Bellandur-Koramangala Flash Flood'),
  lat: z.number().min(12.7).max(13.3).default(12.931),
  lng: z.number().min(77.4).max(77.9).default(77.65),
  radiusKm: z.number().min(0.3).max(8).default(2.0),
  severity: z.enum(['WATCH', 'WARNING', 'SEVERE']).default('SEVERE'),
});
export type SimulationFloodInput = z.infer<typeof SimulationFloodSchema>;

export const SimulationBlockRoadSchema = z.object({
  edgeId: z.string().trim().min(1).max(64),
  blocked: z.boolean().default(true),
});
export type SimulationBlockRoadInput = z.infer<typeof SimulationBlockRoadSchema>;

export const SimulationBreakdownSchema = z.object({
  vehicleId: z.string().trim().min(1).max(64),
});
export type SimulationBreakdownInput = z.infer<typeof SimulationBreakdownSchema>;

export const DashboardStateSchema = z.object({
  sandboxId: z.string(),
  role: RoleSchema,
  weather: WeatherSnapshotSchema,
  warehouses: z.array(WarehouseSchema),
  shelters: z.array(ShelterSchema),
  vehicles: z.array(VehicleSchema),
  hazards: z.array(HazardZoneSchema),
  roadNodes: z.array(RoadNodeSchema),
  roadEdges: z.array(RoadEdgeSchema),
  orders: z.array(ReliefOrderSchema),
  totalOrders: z.number().int().nonnegative(),
  feed: z.array(IncidentMessageSchema),
  simulationRunning: z.boolean(),
});
export type DashboardState = z.infer<typeof DashboardStateSchema>;
