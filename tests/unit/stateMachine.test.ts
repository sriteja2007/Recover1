import { describe, expect, it } from 'vitest';
import {
  assertClaimTransition,
  assertItemTransition,
  assertStaffRole,
  canTransitionClaim,
  canTransitionItem,
} from '@/domain/stateMachine';

describe('claim and item state machines', () => {
  it('permits valid claim lifecycle transitions', () => {
    expect(canTransitionClaim('submitted', 'under_review')).toBe(true);
    expect(canTransitionClaim('under_review', 'approved')).toBe(true);
    expect(canTransitionClaim('approved', 'handed_over')).toBe(true);
    expect(canTransitionClaim('handed_over', 'closed')).toBe(true);
  });

  it('rejects invalid claim transitions', () => {
    expect(() => assertClaimTransition('submitted', 'handed_over')).toThrow();
    expect(() => assertClaimTransition('rejected', 'approved')).toThrow();
    expect(() => assertClaimTransition('closed', 'submitted')).toThrow();
  });

  it('permits valid item status transitions and blocks invalid jumps', () => {
    expect(canTransitionItem('open', 'claim_pending')).toBe(true);
    expect(canTransitionItem('claim_pending', 'approved_for_handover')).toBe(true);
    expect(canTransitionItem('approved_for_handover', 'returned')).toBe(true);
    expect(() => assertItemTransition('open', 'returned')).toThrow();
  });

  it('enforces staff authorization checks', () => {
    expect(() => assertStaffRole('student', 'approve claims')).toThrow(/Unauthorized/);
    expect(() => assertStaffRole('staff', 'approve claims')).not.toThrow();
  });
});
