import { findMatchesForItem } from '@/domain/matching';
import type {
  AnalyticsSummary,
  AuditLogEntry,
  Claim,
  CreateClaimInput,
  CreateItemInput,
  ItemFilterParams,
  ItemReport,
  MatchResult,
  ModerateItemInput,
  NotificationItem,
  PaginatedResult,
  ReviewClaimInput,
  UpdateItemInput,
  UserProfile,
  UserRole,
} from '@/domain/models';
import type { ICampusRecoverRepository } from '@/domain/repository';
import { assertClaimTransition, assertItemTransition, assertStaffRole } from '@/domain/stateMachine';
import {
  assertClientRateLimit,
  sanitizeText,
  validateCreateClaimInput,
  validateCreateItemInput,
  validateImageFile,
  validateReviewClaimInput,
} from '@/domain/validation';
import { createItemSvgDataUrl } from './demoArtwork';
import { createInitialDemoState, type DemoDatabaseState } from './demoSeed';

const STORAGE_KEY = 'campusrecover_demo_state_v1';

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function generateHandoverCode(): string {
  return `CR${Math.floor(1000 + Math.random() * 9000)}`;
}

function readStorage(): DemoDatabaseState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createInitialDemoState();
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = createInitialDemoState();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as DemoDatabaseState;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.items)) {
      const initial = createInitialDemoState();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    return parsed;
  } catch {
    return createInitialDemoState();
  }
}

function writeStorage(state: DemoDatabaseState): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });
}

export class DemoRepository implements ICampusRecoverRepository {
  readonly mode = 'demo' as const;

  private getState(): DemoDatabaseState {
    return readStorage();
  }

  private saveState(state: DemoDatabaseState): void {
    writeStorage(state);
  }

  private getActiveProfile(state: DemoDatabaseState): UserProfile {
    return state.profiles[state.activeDemoRole];
  }

  async getCurrentUser(): Promise<UserProfile | null> {
    const state = this.getState();
    return this.getActiveProfile(state);
  }

  async signOut(): Promise<void> {
    // In Demo Mode, switching back to default student persona keeps demo accessible.
    const state = this.getState();
    state.activeDemoRole = 'student';
    this.saveState(state);
  }

  async switchDemoRole(role: UserRole): Promise<UserProfile> {
    const state = this.getState();
    state.activeDemoRole = role;
    this.saveState(state);
    return state.profiles[role];
  }

  async resetDemoData(): Promise<void> {
    const fresh = createInitialDemoState();
    this.saveState(fresh);
  }

  async listItems(filters: ItemFilterParams = {}): Promise<PaginatedResult<ItemReport>> {
    const state = this.getState();
    const page = Math.max(1, filters.page ?? 1);
    const pageSize = Math.max(1, Math.min(24, filters.pageSize ?? 6));
    const search = filters.search?.trim().toLowerCase() ?? '';

    const filtered = state.items
      .filter((item) => !item.isHiddenByModeration)
      .filter((item) => {
        if (filters.kind && filters.kind !== 'all' && item.kind !== filters.kind) return false;
        if (filters.category && filters.category !== 'all' && item.category !== filters.category) return false;
        if (filters.campusZone && filters.campusZone !== 'all' && item.campusZone !== filters.campusZone) return false;
        if (filters.color && filters.color !== 'all' && item.color !== filters.color) return false;
        if (filters.status && filters.status !== 'all') {
          if (filters.status === 'active') {
            if (!['open', 'matched', 'claim_pending'].includes(item.status)) return false;
          } else if (item.status !== filters.status) {
            return false;
          }
        }
        if (filters.dateFrom && item.eventDate < filters.dateFrom) return false;
        if (filters.dateTo && item.eventDate > filters.dateTo) return false;
        if (search) {
          const haystack = `${item.title} ${item.brand} ${item.description} ${item.campusZone} ${item.areaHint} ${item.category}`.toLowerCase();
          if (!haystack.includes(search)) return false;
        }
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * pageSize;

    // Strip private verificationPrompt for items not owned by current user unless staff
    const activeUser = this.getActiveProfile(state);
    const pageItems = filtered.slice(start, start + pageSize).map((item) =>
      activeUser.role === 'staff' || item.reporterId === activeUser.id
        ? item
        : { ...item, verificationPrompt: null },
    );

    return {
      items: pageItems,
      total,
      page: safePage,
      pageSize,
      totalPages,
    };
  }

  async listMyItems(): Promise<ItemReport[]> {
    const state = this.getState();
    const user = this.getActiveProfile(state);
    return state.items
      .filter((item) => item.reporterId === user.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async listAllItemsForStaff(): Promise<ItemReport[]> {
    const state = this.getState();
    const user = this.getActiveProfile(state);
    assertStaffRole(user.role, 'view full staff inventory');
    return [...state.items].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getItemById(itemId: string): Promise<ItemReport | null> {
    const state = this.getState();
    const user = this.getActiveProfile(state);
    const item = state.items.find((i) => i.id === itemId);
    if (!item) return null;
    if (item.isHiddenByModeration && user.role !== 'staff' && item.reporterId !== user.id) {
      return null;
    }
    return user.role === 'staff' || item.reporterId === user.id
      ? item
      : { ...item, verificationPrompt: null };
  }

  async createItem(input: CreateItemInput): Promise<ItemReport> {
    const state = this.getState();
    const user = this.getActiveProfile(state);
    assertClientRateLimit(`demo:createItem:${user.id}`, 12, 60_000);

    const parsed = validateCreateItemInput(input);
    if (!parsed.success) {
      const firstError = Object.values(parsed.fieldErrors)[0] ?? 'Invalid report fields.';
      throw new Error(firstError);
    }

    let imageUrl: string | null = input.imagePreviewDataUrl ?? null;
    if (input.imageFile) {
      const fileCheck = validateImageFile(input.imageFile);
      if (!fileCheck.valid) {
        throw new Error(fileCheck.error ?? 'Invalid image upload.');
      }
      imageUrl = await fileToDataUrl(input.imageFile);
    }
    if (!imageUrl) {
      imageUrl = createItemSvgDataUrl(parsed.data.category, parsed.data.color, parsed.data.title);
    }

    const now = new Date().toISOString();
    const newItem: ItemReport = {
      id: generateId('item'),
      kind: parsed.data.kind,
      title: parsed.data.title,
      category: parsed.data.category,
      color: parsed.data.color,
      brand: parsed.data.brand,
      description: parsed.data.description,
      campusZone: parsed.data.campusZone,
      areaHint: parsed.data.areaHint,
      eventDate: parsed.data.eventDate,
      status: 'open',
      reporterId: user.id,
      reporterDisplayName: user.displayName,
      imageUrl,
      imagePath: null,
      verificationPrompt: parsed.data.verificationPrompt ?? null,
      isHiddenByModeration: false,
      moderationReason: null,
      createdAt: now,
      updatedAt: now,
    };

    // Check immediate matches
    const matches = findMatchesForItem(newItem, state.items, { minScore: 45, limit: 3 });
    if (matches.length > 0 && matches[0].score >= 65) {
      newItem.status = 'matched';
      state.notifications.unshift({
        id: generateId('notif'),
        userId: user.id,
        title: `Potential match found (${matches[0].score}%)`,
        message: `"${matches[0].targetItem.title}" at ${matches[0].targetItem.campusZone} scored ${matches[0].score}% similarity with your new report.`,
        kind: 'match',
        relatedItemId: matches[0].targetItem.id,
        relatedClaimId: null,
        isRead: false,
        createdAt: now,
      });
    }

    state.items.unshift(newItem);
    state.auditLogs.unshift({
      id: generateId('audit'),
      actorId: user.id,
      actorName: user.displayName,
      actorRole: user.role,
      action: 'item.created',
      entityType: 'item',
      entityId: newItem.id,
      summary: `Created ${newItem.kind} report "${newItem.title}"`,
      metadata: { zone: newItem.campusZone, category: newItem.category },
      createdAt: now,
    });

    this.saveState(state);
    return newItem;
  }

  async updateItem(itemId: string, input: UpdateItemInput): Promise<ItemReport> {
    const state = this.getState();
    const user = this.getActiveProfile(state);
    const idx = state.items.findIndex((i) => i.id === itemId);
    if (idx === -1) throw new Error('Item report not found.');
    const existing = state.items[idx];

    if (existing.reporterId !== user.id && user.role !== 'staff') {
      throw new Error('Unauthorized: you can only edit your own item reports.');
    }

    const updated: ItemReport = {
      ...existing,
      title: input.title ? sanitizeText(input.title) : existing.title,
      category: input.category ?? existing.category,
      color: input.color ?? existing.color,
      brand: input.brand ? sanitizeText(input.brand) : existing.brand,
      description: input.description ? sanitizeText(input.description) : existing.description,
      campusZone: input.campusZone ?? existing.campusZone,
      areaHint: input.areaHint ? sanitizeText(input.areaHint) : existing.areaHint,
      eventDate: input.eventDate ?? existing.eventDate,
      verificationPrompt:
        input.verificationPrompt !== undefined
          ? input.verificationPrompt
            ? sanitizeText(input.verificationPrompt)
            : null
          : existing.verificationPrompt,
      updatedAt: new Date().toISOString(),
    };

    state.items[idx] = updated;
    this.saveState(state);
    return updated;
  }

  async archiveItem(itemId: string): Promise<ItemReport> {
    const state = this.getState();
    const user = this.getActiveProfile(state);
    const idx = state.items.findIndex((i) => i.id === itemId);
    if (idx === -1) throw new Error('Item report not found.');
    const existing = state.items[idx];

    if (existing.reporterId !== user.id && user.role !== 'staff') {
      throw new Error('Unauthorized: you can only archive your own item reports.');
    }
    assertItemTransition(existing.status, 'archived');

    const updated: ItemReport = {
      ...existing,
      status: 'archived',
      updatedAt: new Date().toISOString(),
    };
    state.items[idx] = updated;
    this.saveState(state);
    return updated;
  }

  async moderateItem(input: ModerateItemInput): Promise<ItemReport> {
    const state = this.getState();
    const user = this.getActiveProfile(state);
    assertStaffRole(user.role, 'moderate item reports');

    const idx = state.items.findIndex((i) => i.id === input.itemId);
    if (idx === -1) throw new Error('Item report not found.');
    const now = new Date().toISOString();

    const updated: ItemReport = {
      ...state.items[idx],
      isHiddenByModeration: input.hide,
      moderationReason: input.hide ? sanitizeText(input.reason || 'Hidden by campus moderator') : null,
      updatedAt: now,
    };
    state.items[idx] = updated;
    state.auditLogs.unshift({
      id: generateId('audit'),
      actorId: user.id,
      actorName: user.displayName,
      actorRole: 'staff',
      action: input.hide ? 'item.hidden' : 'item.restored',
      entityType: 'item',
      entityId: updated.id,
      summary: `${input.hide ? 'Hidden' : 'Restored'} report "${updated.title}"`,
      metadata: { reason: updated.moderationReason },
      createdAt: now,
    });

    this.saveState(state);
    return updated;
  }

  async getMatchesForItem(itemId: string): Promise<MatchResult[]> {
    const state = this.getState();
    const source = state.items.find((i) => i.id === itemId);
    if (!source) return [];
    const activeUser = this.getActiveProfile(state);
    return findMatchesForItem(source, state.items, { minScore: 28, limit: 6 }).map((match) => ({
      ...match,
      targetItem:
        activeUser.role === 'staff' || match.targetItem.reporterId === activeUser.id
          ? match.targetItem
          : { ...match.targetItem, verificationPrompt: null },
    }));
  }

  async getRecentMatchesForCurrentUser(): Promise<Array<{ myItem: ItemReport; topMatch: MatchResult }>> {
    const state = this.getState();
    const user = this.getActiveProfile(state);
    const myActiveItems = state.items.filter(
      (item) =>
        item.reporterId === user.id &&
        !item.isHiddenByModeration &&
        ['open', 'matched', 'claim_pending'].includes(item.status),
    );
    const results: Array<{ myItem: ItemReport; topMatch: MatchResult }> = [];
    for (const myItem of myActiveItems) {
      const matches = findMatchesForItem(myItem, state.items, { minScore: 40, limit: 1 });
      if (matches.length > 0) {
        results.push({
          myItem,
          topMatch: {
            ...matches[0],
            targetItem:
              user.role === 'staff' || matches[0].targetItem.reporterId === user.id
                ? matches[0].targetItem
                : { ...matches[0].targetItem, verificationPrompt: null },
          },
        });
      }
    }
    return results.sort((a, b) => b.topMatch.score - a.topMatch.score);
  }

  async listSavedItemIds(): Promise<string[]> {
    const state = this.getState();
    const user = this.getActiveProfile(state);
    return state.savedItemIdsByUser[user.id] ?? [];
  }

  async toggleSaveItem(itemId: string): Promise<boolean> {
    const state = this.getState();
    const user = this.getActiveProfile(state);
    const current = state.savedItemIdsByUser[user.id] ?? [];
    const exists = current.includes(itemId);
    state.savedItemIdsByUser[user.id] = exists
      ? current.filter((id) => id !== itemId)
      : [itemId, ...current];
    this.saveState(state);
    return !exists;
  }

  async listMyClaims(): Promise<Array<{ claim: Claim; item: ItemReport }>> {
    const state = this.getState();
    const user = this.getActiveProfile(state);
    return state.claims
      .filter((c) => c.claimantId === user.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((claim) => ({
        claim,
        item: state.items.find((i) => i.id === claim.itemId)!,
      }))
      .filter((entry) => Boolean(entry.item));
  }

  async listClaimsForReview(): Promise<Array<{ claim: Claim; item: ItemReport }>> {
    const state = this.getState();
    const user = this.getActiveProfile(state);
    assertStaffRole(user.role, 'access the staff claim review queue');
    return state.claims
      .slice()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((claim) => ({
        claim,
        item: state.items.find((i) => i.id === claim.itemId)!,
      }))
      .filter((entry) => Boolean(entry.item));
  }

  async getClaimsForItem(itemId: string): Promise<Claim[]> {
    const state = this.getState();
    const user = this.getActiveProfile(state);
    return state.claims.filter(
      (c) => c.itemId === itemId && (user.role === 'staff' || c.claimantId === user.id),
    );
  }

  async submitClaim(input: CreateClaimInput): Promise<Claim> {
    const state = this.getState();
    const user = this.getActiveProfile(state);
    assertClientRateLimit(`demo:submitClaim:${user.id}`, 8, 60_000);

    const parsed = validateCreateClaimInput(input);
    if (!parsed.success) {
      throw new Error(Object.values(parsed.fieldErrors)[0] ?? 'Invalid claim submission.');
    }

    const itemIdx = state.items.findIndex((i) => i.id === parsed.data.itemId);
    if (itemIdx === -1) throw new Error('Target item does not exist.');
    const item = state.items[itemIdx];

    if (item.isHiddenByModeration) {
      throw new Error('This item is hidden by campus moderation and cannot be claimed.');
    }
    if (item.reporterId === user.id) {
      throw new Error('You cannot submit an ownership claim on your own report.');
    }
    if (!['open', 'matched', 'claim_pending'].includes(item.status)) {
      throw new Error(`This item is no longer accepting claims (status: ${item.status}).`);
    }

    const duplicateActive = state.claims.some(
      (c) =>
        c.itemId === item.id &&
        c.claimantId === user.id &&
        ['submitted', 'under_review', 'approved'].includes(c.status),
    );
    if (duplicateActive) {
      throw new Error('You already have an active claim pending for this item.');
    }

    const winnerExists = state.claims.some(
      (c) => c.itemId === item.id && ['approved', 'handed_over', 'closed'].includes(c.status),
    );
    if (winnerExists) {
      throw new Error('An approved claim already exists for this item.');
    }

    let evidenceSignedUrl: string | null = input.evidencePreviewDataUrl ?? null;
    if (input.evidenceFile) {
      const check = validateImageFile(input.evidenceFile);
      if (!check.valid) throw new Error(check.error ?? 'Invalid evidence file.');
      evidenceSignedUrl = await fileToDataUrl(input.evidenceFile);
    }

    const now = new Date().toISOString();
    const newClaim: Claim = {
      id: generateId('claim'),
      itemId: item.id,
      matchedReportId: parsed.data.matchedReportId ?? null,
      claimantId: user.id,
      claimantDisplayName: user.displayName,
      status: 'submitted',
      ownershipStatement: parsed.data.ownershipStatement,
      identifyingDetails: parsed.data.identifyingDetails,
      evidenceImagePath: evidenceSignedUrl ? `demo/${user.id}/evidence.png` : null,
      evidenceSignedUrl,
      handoverCode: null,
      staffReviewerId: null,
      staffNotes: null,
      rejectionReason: null,
      createdAt: now,
      updatedAt: now,
      approvedAt: null,
      handedOverAt: null,
      closedAt: null,
    };

    state.claims.unshift(newClaim);
    if (item.status === 'open' || item.status === 'matched') {
      assertItemTransition(item.status, 'claim_pending');
      state.items[itemIdx] = { ...item, status: 'claim_pending', updatedAt: now };
    }

    state.notifications.unshift({
      id: generateId('notif'),
      userId: state.profiles.staff.id,
      title: 'New ownership claim submitted',
      message: `${user.displayName} submitted a claim for "${item.title}".`,
      kind: 'claim_update',
      relatedItemId: item.id,
      relatedClaimId: newClaim.id,
      isRead: false,
      createdAt: now,
    });

    state.auditLogs.unshift({
      id: generateId('audit'),
      actorId: user.id,
      actorName: user.displayName,
      actorRole: user.role,
      action: 'claim.submitted',
      entityType: 'claim',
      entityId: newClaim.id,
      summary: `Submitted ownership claim for "${item.title}"`,
      metadata: { itemId: item.id },
      createdAt: now,
    });

    this.saveState(state);
    return newClaim;
  }

  async reviewClaim(input: ReviewClaimInput): Promise<Claim> {
    const state = this.getState();
    const user = this.getActiveProfile(state);
    assertStaffRole(user.role, 'review ownership claims');

    const parsed = validateReviewClaimInput(input);
    if (!parsed.success) {
      throw new Error(Object.values(parsed.fieldErrors)[0] ?? 'Invalid review decision.');
    }

    const claimIdx = state.claims.findIndex((c) => c.id === parsed.data.claimId);
    if (claimIdx === -1) throw new Error('Claim not found.');
    const claim = state.claims[claimIdx];
    assertClaimTransition(claim.status, parsed.data.decision);

    const itemIdx = state.items.findIndex((i) => i.id === claim.itemId);
    if (itemIdx === -1) throw new Error('Associated item not found.');
    const item = state.items[itemIdx];
    const now = new Date().toISOString();

    let updatedClaim: Claim;

    if (parsed.data.decision === 'approved') {
      const winnerExists = state.claims.some(
        (c) => c.itemId === claim.itemId && c.id !== claim.id && ['approved', 'handed_over', 'closed'].includes(c.status),
      );
      if (winnerExists) {
        throw new Error('Another claim has already been approved for this item.');
      }
      const code = generateHandoverCode();
      updatedClaim = {
        ...claim,
        status: 'approved',
        handoverCode: code,
        staffReviewerId: user.id,
        staffNotes: parsed.data.staffNotes ?? null,
        approvedAt: now,
        updatedAt: now,
      };
      state.claims[claimIdx] = updatedClaim;

      // Auto-reject competing pending claims on the same item
      state.claims = state.claims.map((c) => {
        if (c.itemId === claim.itemId && c.id !== claim.id && (c.status === 'submitted' || c.status === 'under_review')) {
          return {
            ...c,
            status: 'rejected',
            staffReviewerId: user.id,
            rejectionReason: 'Another verified claim was approved for this item.',
            updatedAt: now,
          };
        }
        return c;
      });

      assertItemTransition(item.status, 'approved_for_handover');
      state.items[itemIdx] = { ...item, status: 'approved_for_handover', updatedAt: now };

      state.notifications.unshift({
        id: generateId('notif'),
        userId: claim.claimantId,
        title: 'Claim approved — ready for pickup',
        message: `Your claim for "${item.title}" was approved! Present code ${code} at Campus Security Desk.`,
        kind: 'handover',
        relatedItemId: item.id,
        relatedClaimId: claim.id,
        isRead: false,
        createdAt: now,
      });
    } else if (parsed.data.decision === 'rejected') {
      updatedClaim = {
        ...claim,
        status: 'rejected',
        staffReviewerId: user.id,
        staffNotes: parsed.data.staffNotes ?? null,
        rejectionReason: parsed.data.rejectionReason ?? 'Insufficient ownership evidence.',
        updatedAt: now,
      };
      state.claims[claimIdx] = updatedClaim;

      const hasOtherActive = state.claims.some(
        (c) => c.itemId === claim.itemId && c.id !== claim.id && ['submitted', 'under_review', 'approved'].includes(c.status),
      );
      if (!hasOtherActive && item.status !== 'open') {
        state.items[itemIdx] = { ...item, status: 'open', updatedAt: now };
      }

      state.notifications.unshift({
        id: generateId('notif'),
        userId: claim.claimantId,
        title: 'Claim update: not approved',
        message: `Your claim for "${item.title}" was declined: ${updatedClaim.rejectionReason}`,
        kind: 'claim_update',
        relatedItemId: item.id,
        relatedClaimId: claim.id,
        isRead: false,
        createdAt: now,
      });
    } else {
      updatedClaim = {
        ...claim,
        status: 'under_review',
        staffReviewerId: user.id,
        staffNotes: parsed.data.staffNotes ?? null,
        updatedAt: now,
      };
      state.claims[claimIdx] = updatedClaim;
    }

    state.auditLogs.unshift({
      id: generateId('audit'),
      actorId: user.id,
      actorName: user.displayName,
      actorRole: 'staff',
      action: `claim.${parsed.data.decision}`,
      entityType: 'claim',
      entityId: updatedClaim.id,
      summary: `Marked claim for "${item.title}" as ${parsed.data.decision}`,
      metadata: { itemId: item.id },
      createdAt: now,
    });

    this.saveState(state);
    return updatedClaim;
  }

  async confirmHandover(claimId: string, handoverCode: string): Promise<Claim> {
    const state = this.getState();
    const user = this.getActiveProfile(state);
    assertStaffRole(user.role, 'confirm item handover');

    const claimIdx = state.claims.findIndex((c) => c.id === claimId);
    if (claimIdx === -1) throw new Error('Claim not found.');
    const claim = state.claims[claimIdx];
    assertClaimTransition(claim.status, 'handed_over');

    if (!claim.handoverCode || handoverCode.trim().toUpperCase() !== claim.handoverCode) {
      throw new Error('Handover code does not match the approved pickup code.');
    }

    const itemIdx = state.items.findIndex((i) => i.id === claim.itemId);
    if (itemIdx === -1) throw new Error('Item not found.');
    const item = state.items[itemIdx];
    const now = new Date().toISOString();

    const updatedClaim: Claim = {
      ...claim,
      status: 'handed_over',
      handedOverAt: now,
      updatedAt: now,
    };
    state.claims[claimIdx] = updatedClaim;

    assertItemTransition(item.status, 'returned');
    state.items[itemIdx] = { ...item, status: 'returned', updatedAt: now };

    // Also mark matched opposite report as returned if linked
    if (claim.matchedReportId) {
      const matchedIdx = state.items.findIndex((i) => i.id === claim.matchedReportId);
      if (matchedIdx !== -1 && state.items[matchedIdx].status !== 'returned') {
        state.items[matchedIdx] = {
          ...state.items[matchedIdx],
          status: 'returned',
          updatedAt: now,
        };
      }
    }

    state.notifications.unshift({
      id: generateId('notif'),
      userId: claim.claimantId,
      title: 'Handover confirmed — item returned',
      message: `"${item.title}" has been verified and handed over.`,
      kind: 'handover',
      relatedItemId: item.id,
      relatedClaimId: claim.id,
      isRead: false,
      createdAt: now,
    });

    state.auditLogs.unshift({
      id: generateId('audit'),
      actorId: user.id,
      actorName: user.displayName,
      actorRole: 'staff',
      action: 'claim.handed_over',
      entityType: 'claim',
      entityId: claim.id,
      summary: `Confirmed handover & marked "${item.title}" returned`,
      metadata: { itemId: item.id },
      createdAt: now,
    });

    this.saveState(state);
    return updatedClaim;
  }

  async closeClaimCase(claimId: string): Promise<Claim> {
    const state = this.getState();
    const user = this.getActiveProfile(state);
    assertStaffRole(user.role, 'close resolved cases');

    const claimIdx = state.claims.findIndex((c) => c.id === claimId);
    if (claimIdx === -1) throw new Error('Claim not found.');
    const claim = state.claims[claimIdx];
    assertClaimTransition(claim.status, 'closed');

    const now = new Date().toISOString();
    const updated: Claim = {
      ...claim,
      status: 'closed',
      closedAt: now,
      updatedAt: now,
    };
    state.claims[claimIdx] = updated;
    state.auditLogs.unshift({
      id: generateId('audit'),
      actorId: user.id,
      actorName: user.displayName,
      actorRole: 'staff',
      action: 'claim.closed',
      entityType: 'claim',
      entityId: claim.id,
      summary: `Closed resolved claim case ${claim.id}`,
      metadata: { itemId: claim.itemId },
      createdAt: now,
    });

    this.saveState(state);
    return updated;
  }

  async listNotifications(): Promise<NotificationItem[]> {
    const state = this.getState();
    const user = this.getActiveProfile(state);
    return state.notifications
      .filter((n) => n.userId === user.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async markNotificationRead(notificationId: string): Promise<void> {
    const state = this.getState();
    const user = this.getActiveProfile(state);
    state.notifications = state.notifications.map((n) =>
      n.id === notificationId && n.userId === user.id ? { ...n, isRead: true } : n,
    );
    this.saveState(state);
  }

  async markAllNotificationsRead(): Promise<void> {
    const state = this.getState();
    const user = this.getActiveProfile(state);
    state.notifications = state.notifications.map((n) =>
      n.userId === user.id ? { ...n, isRead: true } : n,
    );
    this.saveState(state);
  }

  async listAuditLogs(): Promise<AuditLogEntry[]> {
    const state = this.getState();
    const user = this.getActiveProfile(state);
    assertStaffRole(user.role, 'view campus audit history');
    return [...state.auditLogs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getAnalyticsSummary(): Promise<AnalyticsSummary> {
    const state = this.getState();
    const visibleItems = state.items.filter((i) => !i.isHiddenByModeration);
    const openLost = visibleItems.filter((i) => i.kind === 'lost' && ['open', 'matched', 'claim_pending'].includes(i.status)).length;
    const openFound = visibleItems.filter((i) => i.kind === 'found' && ['open', 'matched', 'claim_pending'].includes(i.status)).length;
    const pendingClaims = state.claims.filter((c) => c.status === 'submitted' || c.status === 'under_review').length;
    const approvedHandovers = state.claims.filter((c) => c.status === 'approved').length;
    const returnedCount = visibleItems.filter((i) => i.status === 'returned').length;
    const recoveryRatePercent = visibleItems.length > 0 ? Math.round((returnedCount / visibleItems.length) * 100) : 0;

    const categoryCounts = new Map<ItemReport['category'], number>();
    const zoneCounts = new Map<ItemReport['campusZone'], number>();
    for (const item of visibleItems) {
      categoryCounts.set(item.category, (categoryCounts.get(item.category) ?? 0) + 1);
      zoneCounts.set(item.campusZone, (zoneCounts.get(item.campusZone) ?? 0) + 1);
    }

    const resolvedClaims = state.claims.filter((c) => c.handedOverAt && c.createdAt);
    const avgResolutionHours =
      resolvedClaims.length > 0
        ? Math.round(
            resolvedClaims.reduce((acc, c) => {
              const diff = Date.parse(c.handedOverAt!) - Date.parse(c.createdAt);
              return acc + Math.max(1, diff / 3_600_000);
            }, 0) / resolvedClaims.length,
          )
        : 18;

    return {
      totalItems: visibleItems.length,
      openLost,
      openFound,
      pendingClaims,
      approvedHandovers,
      returnedCount,
      recoveryRatePercent,
      avgResolutionHours,
      categoryBreakdown: [...categoryCounts.entries()]
        .map(([category, count]) => ({ category, count }))
        .sort((a, b) => b.count - a.count),
      zoneBreakdown: [...zoneCounts.entries()]
        .map(([zone, count]) => ({ zone, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 6),
    };
  }
}
