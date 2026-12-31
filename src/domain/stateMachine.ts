import type { ClaimStatus, ItemStatus, UserRole } from './models';

export const CLAIM_TRANSITIONS: Record<ClaimStatus, readonly ClaimStatus[]> = {
  submitted: ['under_review', 'approved', 'rejected'],
  under_review: ['approved', 'rejected'],
  approved: ['handed_over', 'rejected'],
  handed_over: ['closed'],
  rejected: [],
  closed: [],
};

export const ITEM_TRANSITIONS: Record<ItemStatus, readonly ItemStatus[]> = {
  open: ['matched', 'claim_pending', 'archived'],
  matched: ['claim_pending', 'open', 'archived'],
  claim_pending: ['approved_for_handover', 'open', 'matched'],
  approved_for_handover: ['returned', 'open'],
  returned: ['archived'],
  archived: ['open'],
};

export function canTransitionClaim(from: ClaimStatus, to: ClaimStatus): boolean {
  return CLAIM_TRANSITIONS[from].includes(to);
}

export function assertClaimTransition(from: ClaimStatus, to: ClaimStatus): void {
  if (!canTransitionClaim(from, to)) {
    throw new Error(`Invalid claim status transition from "${from}" to "${to}".`);
  }
}

export function canTransitionItem(from: ItemStatus, to: ItemStatus): boolean {
  return ITEM_TRANSITIONS[from].includes(to);
}

export function assertItemTransition(from: ItemStatus, to: ItemStatus): void {
  if (!canTransitionItem(from, to)) {
    throw new Error(`Invalid item status transition from "${from}" to "${to}".`);
  }
}

export function assertStaffRole(role: UserRole, actionDescription: string): void {
  if (role !== 'staff') {
    throw new Error(`Unauthorized: only authorized campus staff can ${actionDescription}.`);
  }
}
