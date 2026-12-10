import type { RoadEdge, RoadNode, RoutePath } from '../../shared/domain.js';
import type { HazardRepository } from '../repositories/interfaces.js';
import { TtlCache } from '../services/ttlCache.js';
import { dijkstraPath, evaluatePathSafety, type RawPath } from './graphSolver.js';

export { evaluatePathSafety };

export interface RoutingResult {
  ok: boolean;
  selectedRoute: RoutePath | null;
  candidateRoutes: RoutePath[];
  reason: string;
}

function collectCandidatePaths(
  nodeMap: Map<string, RoadNode>,
  edges: RoadEdge[],
  originId: string,
  destId: string,
): RawPath[] {
  const primary = dijkstraPath(nodeMap, edges, originId, destId, new Set());
  if (!primary) return [];
  const results: RawPath[] = [primary];
  const seen = new Set<string>([primary.edgeIds.join(',')]);

  for (const edgeId of primary.edgeIds) {
    if (results.length >= 4) break;
    const alt = dijkstraPath(nodeMap, edges, originId, destId, new Set([edgeId]));
    const sig = alt?.edgeIds.join(',');
    if (alt && sig && !seen.has(sig)) {
      seen.add(sig);
      results.push(alt);
    }
  }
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
    const evaluated = collectCandidatePaths(nodeMap, edges, originId, destId).map((raw) =>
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
