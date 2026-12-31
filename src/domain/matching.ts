import { ADJACENT_ZONES, type CampusZone, type ItemCategory, type ItemColor } from './constants';
import type { ItemReport, MatchConfidence, MatchResult, MatchScoreBreakdown } from './models';

export const MATCH_DISCLAIMER =
  'Similarity scores rank candidate reports by metadata overlap and never prove ownership. Human staff verification is required before handover.';

const RELATED_CATEGORIES: Partial<Record<ItemCategory, readonly ItemCategory[]>> = {
  Electronics: ['Accessories & Eyewear', 'Bags & Wallets'],
  'ID & Cards': ['Bags & Wallets', 'Keys & Access'],
  'Bags & Wallets': ['ID & Cards', 'Books & Notes'],
  'Keys & Access': ['ID & Cards', 'Accessories & Eyewear'],
  'Accessories & Eyewear': ['Electronics', 'Bottles & Gear'],
};

const COMPATIBLE_COLORS: Partial<Record<ItemColor, readonly ItemColor[]>> = {
  Black: ['Navy', 'Brown'],
  Navy: ['Black', 'Blue'],
  Blue: ['Navy', 'Emerald'],
  Silver: ['White'],
  White: ['Silver'],
  Gold: ['Brown'],
  Brown: ['Gold', 'Black'],
};

const STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'near',
  'from',
  'that',
  'this',
  'have',
  'lost',
  'found',
  'item',
  'inside',
  'outside',
  'campus',
  'block',
  'floor',
  'left',
  'kept',
  'around',
  'yesterday',
  'today',
  'morning',
  'evening',
  'afternoon',
  'color',
  'colour',
  'very',
  'some',
  'into',
  'onto',
]);

const GENERIC_BRANDS = new Set(['unknown', 'unbranded', 'generic', 'none', 'na', 'n/a', 'other']);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOPWORDS.has(t));
}

function scoreCategory(a: ItemCategory, b: ItemCategory): { score: number; note?: string } {
  if (a === b) return { score: 25, note: `Exact category match (${a})` };
  if (RELATED_CATEGORIES[a]?.includes(b)) {
    return { score: 8, note: `Related category (${a} / ${b})` };
  }
  return { score: 0 };
}

function scoreColor(a: ItemColor, b: ItemColor): { score: number; note?: string } {
  if (a === b) return { score: 15, note: `Exact color match (${a})` };
  if (COMPATIBLE_COLORS[a]?.includes(b)) {
    return { score: 6, note: `Similar color tone (${a} / ${b})` };
  }
  return { score: 0 };
}

function scoreBrand(a: string, b: string): { score: number; note?: string } {
  const normA = a.trim().toLowerCase();
  const normB = b.trim().toLowerCase();
  if (!normA || !normB || GENERIC_BRANDS.has(normA) || GENERIC_BRANDS.has(normB)) {
    return { score: 0 };
  }
  if (normA === normB) {
    return { score: 15, note: `Exact brand/model match (${a.trim()})` };
  }
  if (normA.includes(normB) || normB.includes(normA)) {
    return { score: 12, note: `Brand substring match (${a.trim()} ↔ ${b.trim()})` };
  }
  const tokensA = new Set(tokenize(normA));
  const tokensB = new Set(tokenize(normB));
  const shared = [...tokensA].filter((t) => tokensB.has(t));
  if (shared.length > 0) {
    return { score: 9, note: `Shared brand keyword (${shared.join(', ')})` };
  }
  return { score: 0 };
}

function scoreLocation(a: CampusZone, b: CampusZone): { score: number; note?: string } {
  if (a === b) return { score: 15, note: `Same campus zone (${a})` };
  if (ADJACENT_ZONES[a]?.includes(b)) {
    return { score: 9, note: `Adjacent campus zones (${a} ↔ ${b})` };
  }
  return { score: 0 };
}

function scoreDateProximity(dateA: string, dateB: string): { score: number; note?: string } {
  const msA = Date.parse(`${dateA}T00:00:00Z`);
  const msB = Date.parse(`${dateB}T00:00:00Z`);
  if (Number.isNaN(msA) || Number.isNaN(msB)) return { score: 0 };
  const diffDays = Math.abs(Math.round((msA - msB) / 86_400_000));
  if (diffDays <= 1) {
    return {
      score: 15,
      note: diffDays === 0 ? 'Reported on the exact same date' : 'Reported 1 day apart',
    };
  }
  if (diffDays <= 3) return { score: 12, note: `Reported ${diffDays} days apart` };
  if (diffDays <= 7) return { score: 8, note: `Reported within the same week (${diffDays} days apart)` };
  if (diffDays <= 14) return { score: 4, note: `Reported ${diffDays} days apart` };
  return { score: 0 };
}

function scoreDescription(source: ItemReport, target: ItemReport): { score: number; note?: string } {
  const tokensA = new Set(tokenize(`${source.title} ${source.description} ${source.areaHint}`));
  const tokensB = new Set(tokenize(`${target.title} ${target.description} ${target.areaHint}`));
  if (tokensA.size === 0 || tokensB.size === 0) return { score: 0 };

  const shared = [...tokensA].filter((t) => tokensB.has(t));
  if (shared.length === 0) return { score: 0 };

  const unionSize = new Set([...tokensA, ...tokensB]).size;
  const jaccard = shared.length / unionSize;
  const overlapBoost = Math.min(1, shared.length / 4);
  const combined = Math.round(Math.min(15, (jaccard * 0.55 + overlapBoost * 0.45) * 15));

  if (combined <= 0) return { score: 0 };
  return {
    score: combined,
    note: `Shared description terms: ${shared.slice(0, 5).join(', ')}`,
  };
}

export function getMatchConfidence(score: number): MatchConfidence {
  if (score >= 70) return 'High';
  if (score >= 45) return 'Medium';
  return 'Low';
}

export function computePairwiseMatch(source: ItemReport, candidate: ItemReport): MatchResult {
  const cat = scoreCategory(source.category, candidate.category);
  const col = scoreColor(source.color, candidate.color);
  const brand = scoreBrand(source.brand, candidate.brand);
  const loc = scoreLocation(source.campusZone, candidate.campusZone);
  const date = scoreDateProximity(source.eventDate, candidate.eventDate);
  const desc = scoreDescription(source, candidate);

  const breakdown: MatchScoreBreakdown = {
    categoryScore: cat.score,
    colorScore: col.score,
    brandScore: brand.score,
    locationScore: loc.score,
    dateScore: date.score,
    descriptionScore: desc.score,
  };

  const score =
    breakdown.categoryScore +
    breakdown.colorScore +
    breakdown.brandScore +
    breakdown.locationScore +
    breakdown.dateScore +
    breakdown.descriptionScore;

  const evidence = [cat.note, col.note, brand.note, loc.note, date.note, desc.note].filter(
    (item): item is string => Boolean(item),
  );

  return {
    targetItem: candidate,
    score,
    confidence: getMatchConfidence(score),
    breakdown,
    evidence,
    disclaimer: MATCH_DISCLAIMER,
  };
}

const MATCHABLE_STATUSES = new Set(['open', 'matched', 'claim_pending']);

export function findMatchesForItem(
  source: ItemReport,
  allItems: readonly ItemReport[],
  options: { minScore?: number; limit?: number } = {},
): MatchResult[] {
  const minScore = options.minScore ?? 28;
  const limit = options.limit ?? 6;
  const oppositeKind = source.kind === 'lost' ? 'found' : 'lost';

  return allItems
    .filter(
      (item) =>
        item.id !== source.id &&
        item.kind === oppositeKind &&
        !item.isHiddenByModeration &&
        MATCHABLE_STATUSES.has(item.status),
    )
    .map((candidate) => computePairwiseMatch(source, candidate))
    .filter((match) => match.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
