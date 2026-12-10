import type { Coord, HazardZone, RoadEdge, RoadNode, RoutePath } from '../../shared/domain.js';
import { pointToSegmentDistanceKm } from '../services/geo.js';

export interface RawPath {
  nodeIds: string[];
  edgeIds: string[];
  totalDistanceKm: number;
  estimatedMinutes: number;
}

function pickNearestUnvisited(unvisited: Set<string>, dist: Map<string, number>): string | null {
  let current: string | null = null;
  let best = Infinity;
  for (const id of unvisited) {
    const cost = dist.get(id) ?? Infinity;
    if (cost < best) {
      best = cost;
      current = id;
    }
  }
  return best === Infinity ? null : current;
}

function reconstructRawPath(
  originId: string,
  destId: string,
  prevNode: Map<string, string>,
  prevEdge: Map<string, RoadEdge>,
): RawPath | null {
  if (!prevNode.has(destId) && originId !== destId) return null;
  const nodeIds: string[] = [destId];
  const edgeIds: string[] = [];
  let distKm = 0;
  let mins = 0;
  let cursor = destId;

  while (cursor !== originId) {
    const parent = prevNode.get(cursor);
    const edge = prevEdge.get(cursor);
    if (!parent || !edge) break;
    nodeIds.unshift(parent);
    edgeIds.unshift(edge.id);
    distKm += edge.distanceKm;
    mins += edge.travelMinutes;
    cursor = parent;
  }

  return {
    nodeIds,
    edgeIds,
    totalDistanceKm: Number(distKm.toFixed(2)),
    estimatedMinutes: Number(mins.toFixed(1)),
  };
}

export function dijkstraPath(
  nodes: Map<string, RoadNode>,
  edges: RoadEdge[],
  originId: string,
  destId: string,
  penalizedEdgeIds: Set<string>,
): RawPath | null {
  const dist = new Map<string, number>();
  const prevNode = new Map<string, string>();
  const prevEdge = new Map<string, RoadEdge>();
  const unvisited = new Set<string>(nodes.keys());
  for (const id of nodes.keys()) dist.set(id, Infinity);
  dist.set(originId, 0);

  while (unvisited.size > 0) {
    const current = pickNearestUnvisited(unvisited, dist);
    if (!current || current === destId) break;
    unvisited.delete(current);
    const base = dist.get(current) ?? Infinity;

    for (const edge of edges) {
      if (edge.blocked) continue;
      const next = edge.from === current ? edge.to : edge.to === current ? edge.from : null;
      if (!next || !unvisited.has(next)) continue;
      const alt = base + edge.travelMinutes * (penalizedEdgeIds.has(edge.id) ? 1000 : 1);
      if (alt < (dist.get(next) ?? Infinity)) {
        dist.set(next, alt);
        prevNode.set(next, current);
        prevEdge.set(next, edge);
      }
    }
  }
  return reconstructRawPath(originId, destId, prevNode, prevEdge);
}

export function edgeIntersectsHazards(
  edge: RoadEdge,
  nodeMap: Map<string, RoadNode>,
  hazards: HazardZone[],
): boolean {
  const a = nodeMap.get(edge.from)?.coord;
  const b = nodeMap.get(edge.to)?.coord;
  if (!a || !b) return false;
  return hazards.some(
    (hz) => hz.active && pointToSegmentDistanceKm(hz.center, a, b) <= hz.radiusKm,
  );
}

export function evaluatePathSafety(
  raw: RawPath,
  nodeMap: Map<string, RoadNode>,
  hazards: HazardZone[],
): RoutePath {
  const waypoints: Coord[] = raw.nodeIds
    .map((id) => nodeMap.get(id)?.coord)
    .filter((c): c is Coord => Boolean(c));
  const active = hazards.filter((h) => h.active);
  let minClearance = Infinity;
  let hit: HazardZone | null = null;

  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    if (!a || !b) continue;
    for (const hz of active) {
      const distKm = pointToSegmentDistanceKm(hz.center, a, b);
      minClearance = Math.min(minClearance, distKm - hz.radiusKm);
      if (distKm <= hz.radiusKm && !hit) hit = hz;
    }
  }

  const safe = hit === null;
  const riskScore = !safe
    ? 100
    : minClearance === Infinity || minClearance >= 3
      ? 5
      : Number(Math.max(5, Math.min(85, ((3 - minClearance) / 3) * 80)).toFixed(1));
  return {
    ...raw,
    waypoints,
    riskScore,
    compositeScore: Number((raw.estimatedMinutes + riskScore * 0.35).toFixed(2)),
    safe,
    rejectedReason: hit ? `Intersects hazard zone: ${hit.name}` : null,
  };
}
