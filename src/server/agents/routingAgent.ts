import type { HazardZone, RoadEdge, RoadNode, RoutePath } from '../../shared/domain.js';
import type { HazardRepository } from '../repositories/interfaces.js';
import { TtlCache } from '../services/ttlCache.js';
import {
  dijkstraPath,
  edgeIntersectsHazards,
  evaluatePathSafety,
  type RawPath,
} from './graphSolver.js';

export { evaluatePathSafety };

export interface RoutingResult {
  ok: boolean;
  selectedRoute: RoutePath | null;
  candidateRoutes: RoutePath[];
  reason: string;
}

function addAlternativePaths(
  nodeMap: Map<string, RoadNode>,
  edges: RoadEdge[],
  originId: string,
  destId: string,
  results: RawPath[],
  seen: Set<string>,
  maxTotal: number,
): void {
  const base = dijkstraPath(nodeMap, edges, originId, destId, new Set());
  if (!base) return;
  const baseSig = base.edgeIds.join(',');
  if (!seen.has(baseSig)) {
    seen.add(baseSig);
    results.push(base);
  }
  for (const edgeId of base.edgeIds) {
    if (results.length >= maxTotal) break;
    const alt = dijkstraPath(nodeMap, edges, originId, destId, new Set([edgeId]));
    const sig = alt?.edgeIds.join(',');
    if (alt && sig && !seen.has(sig)) {
      seen.add(sig);
      results.push(alt);
    }
  }
}

function collectCandidatePaths(
  nodeMap: Map<string, RoadNode>,
  edges: RoadEdge[],
  hazards: HazardZone[],
  originId: string,
  destId: string,
): RawPath[] {
  const results: RawPath[] = [];
  const seen = new Set<string>();
  addAlternativePaths(nodeMap, edges, originId, destId, results, seen, 3);

  const safeEdges = edges.filter((e) => !edgeIntersectsHazards(e, nodeMap, hazards));
  addAlternativePaths(nodeMap, safeEdges, originId, destId, results, seen, 5);
  return results;
}

export class RoutingAgent {
  private readonly cache = new TtlCache<RoutingResult>(30_000);

  constructor(private readonly hazardRepo: HazardRepository) {}

  invalidateCache(): void {
    this.cache.clear();
  }

  async findSafeRoute(sandboxId: string, originId: string, destId: string): Promise<RoutingResult> {
    const [nodes, edges, hazards] = await Promise.all([
      this.hazardRepo.listNodes(sandboxId),
      this.hazardRepo.listEdges(sandboxId),
      this.hazardRepo.listHazards(sandboxId),
    ]);
    const blockedSig = edges
      .filter((e) => e.blocked)
      .map((e) => e.id)
      .join(',');
    const hazardSig = hazards
      .filter((h) => h.active)
      .map((h) => `${h.id}:${h.radiusKm}`)
      .join('|');
    const cacheKey = `${sandboxId}:${originId}->${destId}:${blockedSig}:${hazardSig}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;

    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const evaluated = collectCandidatePaths(nodeMap, edges, hazards, originId, destId).map((raw) =>
      evaluatePathSafety(raw, nodeMap, hazards),
    );
    const bestSafe =
      evaluated.filter((r) => r.safe).sort((a, b) => a.compositeScore - b.compositeScore)[0] ??
      null;

    const result: RoutingResult = bestSafe
      ? {
          ok: true,
          selectedRoute: bestSafe,
          candidateRoutes: evaluated,
          reason: `Selected safe route (${bestSafe.totalDistanceKm} km, ${bestSafe.estimatedMinutes} min, risk ${bestSafe.riskScore}/100) from ${evaluated.length} candidate(s).`,
        }
      : {
          ok: false,
          selectedRoute: null,
          candidateRoutes: evaluated,
          reason:
            evaluated.length === 0
              ? 'No connected passable road path exists.'
              : `Rejected all ${evaluated.length} candidate route(s) due to hazard intersection.`,
        };
    this.cache.set(cacheKey, result);
    return result;
  }
}
