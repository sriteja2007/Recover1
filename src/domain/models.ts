import { z } from 'zod';
import {
  CAMPUS_ZONES,
  ITEM_CATEGORIES,
  ITEM_COLORS,
  type CampusZone,
  type ItemCategory,
  type ItemColor,
} from './constants';

export const UserRoleSchema = z.enum(['student', 'staff']);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const AppModeSchema = z.enum(['demo', 'connected']);
export type AppMode = z.infer<typeof AppModeSchema>;

export const ReportKindSchema = z.enum(['lost', 'found']);
export type ReportKind = z.infer<typeof ReportKindSchema>;

export const ItemStatusSchema = z.enum([
  'open',
  'matched',
  'claim_pending',
  'approved_for_handover',
  'returned',
  'archived',
]);
export type ItemStatus = z.infer<typeof ItemStatusSchema>;

export const ClaimStatusSchema = z.enum([
  'submitted',
  'under_review',
  'approved',
  'rejected',
  'handed_over',
  'closed',
]);
export type ClaimStatus = z.infer<typeof ClaimStatusSchema>;

export const CampusZoneSchema = z.enum(CAMPUS_ZONES);
export const ItemCategorySchema = z.enum(ITEM_CATEGORIES);
export const ItemColorSchema = z.enum(ITEM_COLORS);

export interface UserProfile {
  id: string;
  fullName: string;
  displayName: string;
  campusEmail: string;
  department: string;
  role: UserRole;
  avatarInitials: string;
  createdAt: string;
}

export interface ItemReport {
  id: string;
  kind: ReportKind;
  title: string;
  category: ItemCategory;
  color: ItemColor;
  brand: string;
  description: string;
  campusZone: CampusZone;
  areaHint: string;
  eventDate: string; // YYYY-MM-DD
  status: ItemStatus;
  reporterId: string;
  reporterDisplayName: string;
  imageUrl: string | null;
  imagePath: string | null;
  verificationPrompt: string | null;
  isHiddenByModeration: boolean;
  moderationReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Claim {
  id: string;
  itemId: string;
  matchedReportId: string | null;
  claimantId: string;
  claimantDisplayName: string;
  status: ClaimStatus;
  ownershipStatement: string;
  identifyingDetails: string;
  evidenceImagePath: string | null;
  evidenceSignedUrl: string | null;
  handoverCode: string | null;
  staffReviewerId: string | null;
  staffNotes: string | null;
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  handedOverAt: string | null;
  closedAt: string | null;
}

export interface MatchScoreBreakdown {
  categoryScore: number;
  colorScore: number;
  brandScore: number;
  locationScore: number;
  dateScore: number;
  descriptionScore: number;
}

export type MatchConfidence = 'High' | 'Medium' | 'Low';

export interface MatchResult {
  targetItem: ItemReport;
  score: number;
  confidence: MatchConfidence;
  breakdown: MatchScoreBreakdown;
  evidence: string[];
  disclaimer: string;
}

export type NotificationKind = 'match' | 'claim_update' | 'handover' | 'moderation' | 'system';

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  kind: NotificationKind;
  relatedItemId: string | null;
  relatedClaimId: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  entityType: 'item' | 'claim' | 'user' | 'system';
  entityId: string;
  summary: string;
  metadata: Record<string, string | number | boolean | null>;
  createdAt: string;
}

export interface ItemFilterParams {
  search?: string;
  kind?: ReportKind | 'all';
  category?: ItemCategory | 'all';
  campusZone?: CampusZone | 'all';
  color?: ItemColor | 'all';
  status?: ItemStatus | 'active' | 'all';
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AnalyticsSummary {
  totalItems: number;
  openLost: number;
  openFound: number;
  pendingClaims: number;
  approvedHandovers: number;
  returnedCount: number;
  recoveryRatePercent: number;
  avgResolutionHours: number;
  categoryBreakdown: Array<{ category: ItemCategory; count: number }>;
  zoneBreakdown: Array<{ zone: CampusZone; count: number }>;
}

export interface CreateItemInput {
  kind: ReportKind;
  title: string;
  category: ItemCategory;
  color: ItemColor;
  brand: string;
  description: string;
  campusZone: CampusZone;
  areaHint: string;
  eventDate: string;
  verificationPrompt?: string;
  imageFile?: File | null;
  imagePreviewDataUrl?: string | null;
}

export interface UpdateItemInput {
  title?: string;
  category?: ItemCategory;
  color?: ItemColor;
  brand?: string;
  description?: string;
  campusZone?: CampusZone;
  areaHint?: string;
  eventDate?: string;
  verificationPrompt?: string | null;
}

export interface CreateClaimInput {
  itemId: string;
  matchedReportId?: string | null;
  ownershipStatement: string;
  identifyingDetails: string;
  evidenceFile?: File | null;
  evidencePreviewDataUrl?: string | null;
}

export interface ReviewClaimInput {
  claimId: string;
  decision: 'under_review' | 'approved' | 'rejected';
  staffNotes?: string;
  rejectionReason?: string;
}

export interface ModerateItemInput {
  itemId: string;
  hide: boolean;
  reason?: string;
}
