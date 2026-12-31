import { describe, expect, it } from 'vitest';
import { computePairwiseMatch, findMatchesForItem, MATCH_DISCLAIMER } from '@/domain/matching';
import type { ItemReport } from '@/domain/models';

function makeItem(overrides: Partial<ItemReport>): ItemReport {
  return {
    id: 'item-1',
    kind: 'lost',
    title: 'Sony WH-1000XM4 Headphones',
    category: 'Electronics',
    color: 'Black',
    brand: 'Sony',
    description: 'Matte black wireless headphones in charcoal zip travel case.',
    campusZone: 'Central Library',
    areaHint: '2nd Floor Reading Wing',
    eventDate: '2026-12-30',
    status: 'open',
    reporterId: 'user-1',
    reporterDisplayName: 'Aarav K.',
    imageUrl: null,
    imagePath: null,
    verificationPrompt: null,
    isHiddenByModeration: false,
    moderationReason: null,
    createdAt: '2026-12-30T10:00:00Z',
    updatedAt: '2026-12-30T10:00:00Z',
    ...overrides,
  };
}

describe('matching engine', () => {
  it('ranks high-confidence opposite-kind matches with full evidence breakdown', () => {
    const lost = makeItem({ id: 'lost-1', kind: 'lost' });
    const found = makeItem({
      id: 'found-1',
      kind: 'found',
      reporterId: 'staff-1',
      title: 'Sony WH-1000XM4 Wireless Headphones in Case',
      description: 'Found matte black wireless headphones in charcoal zip case near reading hall.',
      eventDate: '2026-12-31',
    });

    const match = computePairwiseMatch(lost, found);
    expect(match.score).toBeGreaterThanOrEqual(85);
    expect(match.confidence).toBe('High');
    expect(match.breakdown.categoryScore).toBe(25);
    expect(match.breakdown.colorScore).toBe(15);
    expect(match.breakdown.brandScore).toBe(15);
    expect(match.breakdown.locationScore).toBe(15);
    expect(match.breakdown.dateScore).toBe(15);
    expect(match.evidence.length).toBeGreaterThanOrEqual(4);
    expect(match.disclaimer).toBe(MATCH_DISCLAIMER);
  });

  it('awards partial location score for adjacent campus zones', () => {
    const lost = makeItem({ id: 'lost-boat', campusZone: 'Himgiri Hostel', brand: 'boAt' });
    const adjacentFound = makeItem({
      id: 'found-boat',
      kind: 'found',
      campusZone: 'Kailash Mess',
      brand: 'boAt',
    });
    const farFound = makeItem({
      id: 'found-far',
      kind: 'found',
      campusZone: 'Tagore Auditorium',
      brand: 'boAt',
    });

    const adjacentMatch = computePairwiseMatch(lost, adjacentFound);
    const farMatch = computePairwiseMatch(lost, farFound);
    expect(adjacentMatch.breakdown.locationScore).toBe(9);
    expect(farMatch.breakdown.locationScore).toBe(0);
    expect(adjacentMatch.score).toBeGreaterThan(farMatch.score);
  });

  it('never matches same-kind, hidden, or returned items', () => {
    const lost = makeItem({ id: 'lost-1', kind: 'lost' });
    const sameKind = makeItem({ id: 'lost-2', kind: 'lost' });
    const hiddenFound = makeItem({ id: 'found-hidden', kind: 'found', isHiddenByModeration: true });
    const returnedFound = makeItem({ id: 'found-ret', kind: 'found', status: 'returned' });
    const openFound = makeItem({ id: 'found-open', kind: 'found', status: 'open' });

    const matches = findMatchesForItem(lost, [sameKind, hiddenFound, returnedFound, openFound]);
    expect(matches).toHaveLength(1);
    expect(matches[0].targetItem.id).toBe('found-open');
  });
});
