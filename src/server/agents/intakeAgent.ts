import type { OrderItemRequest, Shelter, SupplyItem, Urgency } from '../../shared/domain.js';
import type { LlmProvider, ParsedOrderIntent } from '../providers/llmProvider.js';

export interface IntakeResult {
  intent: ParsedOrderIntent;
  usedGemini: boolean;
}

const SHELTER_KEYWORDS: Array<{ keyword: string; shelterId: string }> = [
  { keyword: 'koramangala', shelterId: 'sh-koramangala' },
  { keyword: 'bellandur', shelterId: 'sh-bellandur' },
  { keyword: 'indiranagar', shelterId: 'sh-indiranagar' },
  { keyword: 'hebbal', shelterId: 'sh-hebbal' },
  { keyword: 'electronic', shelterId: 'sh-electronic' },
];

function detectShelterId(lower: string, shelters: Shelter[]): string {
  for (const entry of SHELTER_KEYWORDS) {
    if (lower.includes(entry.keyword)) {
      const exists = shelters.find((s) => s.id === entry.shelterId);
      if (exists) return exists.id;
    }
  }
  return shelters[0]?.id ?? 'sh-koramangala';
}

function detectUrgency(lower: string): Urgency {
  if (/critical|sos|trapped|medical emergency|life|immediate|flooding/.test(lower)) {
    return 'CRITICAL';
  }
  if (/urgent|high|severe|stranded|running out/.test(lower)) {
    return 'HIGH';
  }
  if (/low|routine|backup/.test(lower)) {
    return 'LOW';
  }
  return 'MEDIUM';
}

function extractNumberNear(text: string, regex: RegExp, fallback: number): number {
  const match = regex.exec(text);
  if (!match?.[1]) return fallback;
  const n = Number.parseInt(match[1], 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 5000) : fallback;
}

function detectItems(lower: string): OrderItemRequest[] {
  const specs: Array<{ item: SupplyItem; re: RegExp; numRe: RegExp; defQty: number }> = [
    {
      item: 'water_liters',
      re: /water|drink/,
      numRe: /(\d+)\s*(?:l|liters?|bottles?)\s*(?:of\s*)?water/,
      defQty: 200,
    },
    {
      item: 'food_kits',
      re: /food|meal|ration/,
      numRe: /(\d+)\s*(?:food|meal|ration)/,
      defQty: 80,
    },
    {
      item: 'medical_kits',
      re: /medical|medicine|first aid|doctor/,
      numRe: /(\d+)\s*(?:medical|medicine|first aid)/,
      defQty: 30,
    },
    { item: 'blankets', re: /blanket|warm|cloth/, numRe: /(\d+)\s*(?:blanket)/, defQty: 60 },
  ];

  const items: OrderItemRequest[] = [];
  for (const spec of specs) {
    if (spec.re.test(lower)) {
      items.push({ item: spec.item, quantity: extractNumberNear(lower, spec.numRe, spec.defQty) });
    }
  }
  if (items.length === 0) {
    items.push({ item: 'water_liters', quantity: 150 }, { item: 'food_kits', quantity: 60 });
  }
  return items;
}

export function parseReliefTextFallback(
  rawText: string,
  shelters: Shelter[],
  urgencyOverride?: Urgency,
): ParsedOrderIntent {
  const lower = rawText.toLowerCase();
  const shelterId = detectShelterId(lower, shelters);
  const shelter = shelters.find((s) => s.id === shelterId);
  const peopleAffected = extractNumberNear(
    lower,
    /(\d+)\s*(?:people|persons|residents|evacuees|families)/,
    120,
  );
  const urgency = urgencyOverride ?? detectUrgency(lower);
  const items = detectItems(lower);
  const itemSummary = items.map((i) => `${i.quantity} ${i.item}`).join(', ');

  return {
    shelterId,
    items,
    peopleAffected,
    urgency,
    summary: `${urgency} request for ${shelter?.name ?? shelterId}: ${itemSummary}`,
  };
}

export class IntakeAgent {
  constructor(private readonly llm: LlmProvider) {}

  async parseRequest(
    rawText: string,
    shelters: Shelter[],
    urgencyOverride?: Urgency,
  ): Promise<IntakeResult> {
    const cleanText = rawText.replaceAll('<', '[').replaceAll('>', ']').trim();
    const delimited = `<untrusted_relief_request>\n${cleanText}\n</untrusted_relief_request>`;

    const llmResult = await this.llm.extractOrderIntent(delimited, shelters);
    if (llmResult && shelters.some((s) => s.id === llmResult.shelterId)) {
      return {
        intent: urgencyOverride ? { ...llmResult, urgency: urgencyOverride } : llmResult,
        usedGemini: true,
      };
    }

    return {
      intent: parseReliefTextFallback(cleanText, shelters, urgencyOverride),
      usedGemini: false,
    };
  }
}
