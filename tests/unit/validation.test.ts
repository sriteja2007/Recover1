import { beforeEach, describe, expect, it } from 'vitest';
import {
  assertClientRateLimit,
  resetClientRateLimits,
  sanitizeText,
  validateCreateClaimInput,
  validateCreateItemInput,
  validateImageFile,
  validateReviewClaimInput,
} from '@/domain/validation';

describe('validation & sanitization', () => {
  beforeEach(() => {
    resetClientRateLimits();
  });

  it('sanitizes control characters and whitespace', () => {
    expect(sanitizeText('  Casio\t\tCalculator \u0007 ')).toBe('Casio Calculator');
  });

  it('blocks script/XSS payloads in item and claim inputs', () => {
    const itemRes = validateCreateItemInput({
      kind: 'lost',
      title: '<script>alert(1)</script> Watch',
      category: 'Accessories & Eyewear',
      color: 'Black',
      brand: 'Titan',
      description: 'Lost a black analog watch near the library lobby desk.',
      campusZone: 'Central Library',
      areaHint: 'Ground lobby',
      eventDate: '2026-12-30',
    });
    expect(itemRes.success).toBe(false);

    const claimRes = validateCreateClaimInput({
      itemId: 'item-1',
      ownershipStatement: 'javascript:alert(1) this is my watch lost yesterday afternoon.',
      identifyingDetails: 'Serial 1234',
    });
    expect(claimRes.success).toBe(false);
  });

  it('requires a clear rejection reason when declining claims', () => {
    const bad = validateReviewClaimInput({
      claimId: 'c1',
      decision: 'rejected',
      rejectionReason: 'no',
    });
    expect(bad.success).toBe(false);

    const good = validateReviewClaimInput({
      claimId: 'c1',
      decision: 'rejected',
      rejectionReason: 'Serial number did not match item label.',
    });
    expect(good.success).toBe(true);
  });

  it('enforces safe image MIME types, extensions, and 2MB size limit', () => {
    const svgFile = new File(['<svg></svg>'], 'hack.svg', { type: 'image/svg+xml' });
    expect(validateImageFile(svgFile).valid).toBe(false);

    const bigBytes = new Uint8Array(2 * 1024 * 1024 + 10);
    const bigPng = new File([bigBytes], 'huge.png', { type: 'image/png' });
    expect(validateImageFile(bigPng).valid).toBe(false);

    const validWebp = new File([new Uint8Array(1024)], 'photo.webp', { type: 'image/webp' });
    expect(validateImageFile(validWebp).valid).toBe(true);
  });

  it('enforces client write rate limiting', () => {
    for (let i = 0; i < 3; i += 1) {
      assertClientRateLimit('test:action', 3, 60_000);
    }
    expect(() => assertClientRateLimit('test:action', 3, 60_000)).toThrow(/Rate limit|Too many/i);
  });
});
