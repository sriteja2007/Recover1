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
} from '@/domain/models';
import type {
  ICampusRecoverRepository,
  SignInCredentials,
  SignUpCredentials,
} from '@/domain/repository';
import {
  assertClientRateLimit,
  sanitizeText,
  validateCreateClaimInput,
  validateCreateItemInput,
  validateImageFile,
  validateReviewClaimInput,
} from '@/domain/validation';
import { getSupabaseClient } from './supabaseClient';

interface DbItemRow {
  id: string;
  kind: ItemReport['kind'];
  title: string;
  category: ItemReport['category'];
  color: ItemReport['color'];
  brand: string;
  description: string;
  campus_zone: ItemReport['campusZone'];
  area_hint: string;
  event_date: string;
  status: ItemReport['status'];
  reporter_id: string;
  reporter_display_name: string;
  image_path: string | null;
  is_hidden_by_moderation: boolean;
  moderation_reason: string | null;
  created_at: string;
  updated_at: string;
}

interface DbClaimRow {
  id: string;
  item_id: string;
  matched_report_id: string | null;
  claimant_id: string;
  claimant_display_name: string;
  status: Claim['status'];
  ownership_statement: string;
  identifying_details: string;
  evidence_image_path: string | null;
  handover_code: string | null;
  staff_reviewer_id: string | null;
  staff_notes: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
  approved_at: string | null;
  handed_over_at: string | null;
  closed_at: string | null;
}

interface DbProfileRow {
  id: string;
  full_name: string;
  display_name: string;
  campus_email: string;
  department: string;
  role: UserProfile['role'];
  avatar_initials: string;
  created_at: string;
}

function mapProfile(row: DbProfileRow): UserProfile {
  return {
    id: row.id,
    fullName: row.full_name,
    displayName: row.display_name,
    campusEmail: row.campus_email,
    department: row.department,
    role: row.role,
    avatarInitials: row.avatar_initials,
    createdAt: row.created_at,
  };
}

function mapItem(row: DbItemRow, imageUrl: string | null = null, verificationPrompt: string | null = null): ItemReport {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    category: row.category,
    color: row.color,
    brand: row.brand,
    description: row.description,
    campusZone: row.campus_zone,
    areaHint: row.area_hint,
    eventDate: row.event_date,
    status: row.status,
    reporterId: row.reporter_id,
    reporterDisplayName: row.reporter_display_name,
    imageUrl,
    imagePath: row.image_path,
    verificationPrompt,
    isHiddenByModeration: row.is_hidden_by_moderation,
    moderationReason: row.moderation_reason,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapClaim(row: DbClaimRow, evidenceSignedUrl: string | null = null): Claim {
  return {
    id: row.id,
    itemId: row.item_id,
    matchedReportId: row.matched_report_id,
    claimantId: row.claimant_id,
    claimantDisplayName: row.claimant_display_name,
    status: row.status,
    ownershipStatement: row.ownership_statement,
    identifyingDetails: row.identifying_details,
    evidenceImagePath: row.evidence_image_path,
    evidenceSignedUrl,
    handoverCode: row.handover_code,
    staffReviewerId: row.staff_reviewer_id,
    staffNotes: row.staff_notes,
    rejectionReason: row.rejection_reason,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    approvedAt: row.approved_at,
    handedOverAt: row.handed_over_at,
    closedAt: row.closed_at,
  };
}

function formatSupabaseError(err: unknown, fallback: string): Error {
  if (err && typeof err === 'object' && 'message' in err && typeof err.message === 'string') {
    return new Error(err.message);
  }
  return new Error(fallback);
}

export class SupabaseRepository implements ICampusRecoverRepository {
  readonly mode = 'connected' as const;

  private async signStoragePath(bucket: 'item-photos' | 'claim-evidence', path: string | null): Promise<string | null> {
    if (!path) return null;
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 3600);
    if (error) return null;
    return data.signedUrl;
  }

  private async hydrateItems(rows: DbItemRow[]): Promise<ItemReport[]> {
    return Promise.all(
      rows.map(async (row) => {
        const imageUrl = await this.signStoragePath('item-photos', row.image_path);
        return mapItem(row, imageUrl);
      }),
    );
  }

  async getCurrentUser(): Promise<UserProfile | null> {
    const supabase = getSupabaseClient();
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError) throw formatSupabaseError(authError, 'Unable to verify authentication session.');
    if (!authData.user) return null;

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authData.user.id)
      .maybeSingle();

    if (error) throw formatSupabaseError(error, 'Failed to load user profile.');
    if (!data) return null;
    return mapProfile(data as DbProfileRow);
  }

  async signIn(credentials: SignInCredentials): Promise<UserProfile> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: credentials.email.trim(),
      password: credentials.password,
    });
    if (error || !data.user) {
      throw formatSupabaseError(error, 'Sign-in failed. Please check your campus email and password.');
    }
    const profile = await this.getCurrentUser();
    if (!profile) {
      throw new Error('Signed in, but campus profile record is missing.');
    }
    return profile;
  }

  async signUp(credentials: SignUpCredentials): Promise<UserProfile> {
    const supabase = getSupabaseClient();
    const fullName = sanitizeText(credentials.fullName);
    const parts = fullName.split(' ').filter(Boolean);
    const displayName = parts.length > 1 ? `${parts[0]} ${parts[1][0]}.` : fullName;
    const initials = parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || 'CR';

    const { data, error } = await supabase.auth.signUp({
      email: credentials.email.trim(),
      password: credentials.password,
    });
    if (error || !data.user) {
      throw formatSupabaseError(error, 'Unable to register campus account.');
    }

    const { error: profileError } = await supabase.from('profiles').insert({
      id: data.user.id,
      full_name: fullName,
      display_name: displayName,
      campus_email: credentials.email.trim().toLowerCase(),
      department: sanitizeText(credentials.department),
      role: 'student',
      avatar_initials: initials,
    });

    if (profileError) {
      throw formatSupabaseError(profileError, 'Account created, but profile initialization failed.');
    }

    const profile = await this.getCurrentUser();
    if (!profile) {
      throw new Error('Check your email to confirm your account before signing in.');
    }
    return profile;
  }

  async signOut(): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.auth.signOut();
    if (error) throw formatSupabaseError(error, 'Failed to sign out.');
  }

  async listItems(filters: ItemFilterParams = {}): Promise<PaginatedResult<ItemReport>> {
    const supabase = getSupabaseClient();
    const page = Math.max(1, filters.page ?? 1);
    const pageSize = Math.max(1, Math.min(24, filters.pageSize ?? 6));
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    let query = supabase
      .from('item_reports')
      .select('*', { count: 'exact' })
      .eq('is_hidden_by_moderation', false)
      .order('created_at', { ascending: false });

    if (filters.kind && filters.kind !== 'all') query = query.eq('kind', filters.kind);
    if (filters.category && filters.category !== 'all') query = query.eq('category', filters.category);
    if (filters.campusZone && filters.campusZone !== 'all') query = query.eq('campus_zone', filters.campusZone);
    if (filters.color && filters.color !== 'all') query = query.eq('color', filters.color);
    if (filters.status && filters.status !== 'all') {
      if (filters.status === 'active') {
        query = query.in('status', ['open', 'matched', 'claim_pending']);
      } else {
        query = query.eq('status', filters.status);
      }
    }
    if (filters.dateFrom) query = query.gte('event_date', filters.dateFrom);
    if (filters.dateTo) query = query.lte('event_date', filters.dateTo);
    if (filters.search?.trim()) {
      const term = filters.search.trim().replace(/[%_]/g, '');
      query = query.or(`title.ilike.%${term}%,brand.ilike.%${term}%,description.ilike.%${term}%`);
    }

    const { data, error, count } = await query.range(from, to);
    if (error) throw formatSupabaseError(error, 'Unable to load campus items.');

    const items = await this.hydrateItems((data ?? []) as DbItemRow[]);
    const total = count ?? items.length;
    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async listMyItems(): Promise<ItemReport[]> {
    const user = await this.getCurrentUser();
    if (!user) throw new Error('Authentication required.');
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('item_reports')
      .select('*')
      .eq('reporter_id', user.id)
      .order('created_at', { ascending: false });
    if (error) throw formatSupabaseError(error, 'Unable to fetch your reports.');
    return this.hydrateItems((data ?? []) as DbItemRow[]);
  }

  async listAllItemsForStaff(): Promise<ItemReport[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('item_reports')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw formatSupabaseError(error, 'Unable to fetch staff item inventory.');
    return this.hydrateItems((data ?? []) as DbItemRow[]);
  }

  async getItemById(itemId: string): Promise<ItemReport | null> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('item_reports')
      .select('*')
      .eq('id', itemId)
      .maybeSingle();
    if (error) throw formatSupabaseError(error, 'Failed to load item details.');
    if (!data) return null;

    const row = data as DbItemRow;
    const [imageUrl, secretRes] = await Promise.all([
      this.signStoragePath('item-photos', row.image_path),
      supabase
        .from('item_verification_secrets')
        .select('verification_prompt')
        .eq('item_id', itemId)
        .maybeSingle(),
    ]);
    const prompt = (secretRes.data as { verification_prompt: string } | null)?.verification_prompt ?? null;
    return mapItem(row, imageUrl, prompt);
  }

  async createItem(input: CreateItemInput): Promise<ItemReport> {
    const user = await this.getCurrentUser();
    if (!user) throw new Error('Please sign in to submit a lost or found report.');
    assertClientRateLimit(`connected:createItem:${user.id}`, 8, 60_000);

    const parsed = validateCreateItemInput(input);
    if (!parsed.success) {
      throw new Error(Object.values(parsed.fieldErrors)[0] ?? 'Invalid item fields.');
    }

    const supabase = getSupabaseClient();
    let imagePath: string | null = null;
    if (input.imageFile) {
      const check = validateImageFile(input.imageFile);
      if (!check.valid) throw new Error(check.error ?? 'Invalid image upload.');
      const ext = input.imageFile.name.split('.').pop()?.toLowerCase() || 'jpg';
      imagePath = `${user.id}/${crypto.randomUUID()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from('item-photos')
        .upload(imagePath, input.imageFile, { contentType: input.imageFile.type, upsert: false });
      if (uploadError) throw formatSupabaseError(uploadError, 'Failed to upload item photo.');
    }

    const { data, error } = await supabase
      .from('item_reports')
      .insert({
        kind: parsed.data.kind,
        title: parsed.data.title,
        category: parsed.data.category,
        color: parsed.data.color,
        brand: parsed.data.brand,
        description: parsed.data.description,
        campus_zone: parsed.data.campusZone,
        area_hint: parsed.data.areaHint,
        event_date: parsed.data.eventDate,
        status: 'open',
        reporter_id: user.id,
        reporter_display_name: user.displayName,
        image_path: imagePath,
      })
      .select()
      .single();

    if (error) throw formatSupabaseError(error, 'Failed to create report.');
    const createdRow = data as DbItemRow;

    if (parsed.data.verificationPrompt) {
      await supabase.from('item_verification_secrets').insert({
        item_id: createdRow.id,
        reporter_id: user.id,
        verification_prompt: parsed.data.verificationPrompt,
      });
    }

    const signed = await this.signStoragePath('item-photos', createdRow.image_path);
    return mapItem(createdRow, signed, parsed.data.verificationPrompt ?? null);
  }

  async updateItem(itemId: string, input: UpdateItemInput): Promise<ItemReport> {
    const supabase = getSupabaseClient();
    const patch: Record<string, unknown> = {};
    if (input.title !== undefined) patch.title = sanitizeText(input.title);
    if (input.category !== undefined) patch.category = input.category;
    if (input.color !== undefined) patch.color = input.color;
    if (input.brand !== undefined) patch.brand = sanitizeText(input.brand);
    if (input.description !== undefined) patch.description = sanitizeText(input.description);
    if (input.campusZone !== undefined) patch.campus_zone = input.campusZone;
    if (input.areaHint !== undefined) patch.area_hint = sanitizeText(input.areaHint);
    if (input.eventDate !== undefined) patch.event_date = input.eventDate;

    const { data, error } = await supabase
      .from('item_reports')
      .update(patch)
      .eq('id', itemId)
      .select()
      .single();
    if (error) throw formatSupabaseError(error, 'Failed to update report.');
    const row = data as DbItemRow;
    return mapItem(row, await this.signStoragePath('item-photos', row.image_path));
  }

  async archiveItem(itemId: string): Promise<ItemReport> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('item_reports')
      .update({ status: 'archived' })
      .eq('id', itemId)
      .select()
      .single();
    if (error) throw formatSupabaseError(error, 'Failed to archive report.');
    const row = data as DbItemRow;
    return mapItem(row, await this.signStoragePath('item-photos', row.image_path));
  }

  async moderateItem(input: ModerateItemInput): Promise<ItemReport> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('moderate_item', {
      p_item_id: input.itemId,
      p_hide: input.hide,
      p_reason: input.reason ?? null,
    });
    if (error) throw formatSupabaseError(error, 'Failed to moderate report.');
    const row = data as DbItemRow;
    return mapItem(row, await this.signStoragePath('item-photos', row.image_path));
  }

  async getMatchesForItem(itemId: string): Promise<MatchResult[]> {
    const source = await this.getItemById(itemId);
    if (!source) return [];
    const oppositeKind = source.kind === 'lost' ? 'found' : 'lost';
    const { items } = await this.listItems({ kind: oppositeKind, status: 'active', pageSize: 24 });
    return findMatchesForItem(source, items, { minScore: 28, limit: 6 });
  }

  async getRecentMatchesForCurrentUser(): Promise<Array<{ myItem: ItemReport; topMatch: MatchResult }>> {
    const myItems = await this.listMyItems();
    const active = myItems.filter((i) => ['open', 'matched', 'claim_pending'].includes(i.status));
    if (active.length === 0) return [];
    const { items: pool } = await this.listItems({ status: 'active', pageSize: 24 });
    const out: Array<{ myItem: ItemReport; topMatch: MatchResult }> = [];
    for (const myItem of active) {
      const matches = findMatchesForItem(myItem, pool, { minScore: 40, limit: 1 });
      if (matches.length > 0) out.push({ myItem, topMatch: matches[0] });
    }
    return out.sort((a, b) => b.topMatch.score - a.topMatch.score);
  }

  async listSavedItemIds(): Promise<string[]> {
    const user = await this.getCurrentUser();
    if (!user) return [];
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('saved_items')
      .select('item_id')
      .eq('user_id', user.id);
    if (error) throw formatSupabaseError(error, 'Failed to load saved items.');
    return (data ?? []).map((r: { item_id: string }) => r.item_id);
  }

  async toggleSaveItem(itemId: string): Promise<boolean> {
    const user = await this.getCurrentUser();
    if (!user) throw new Error('Sign in to save items.');
    const supabase = getSupabaseClient();
    const saved = await this.listSavedItemIds();
    if (saved.includes(itemId)) {
      const { error } = await supabase
        .from('saved_items')
        .delete()
        .eq('user_id', user.id)
        .eq('item_id', itemId);
      if (error) throw formatSupabaseError(error, 'Failed to remove saved item.');
      return false;
    }
    const { error } = await supabase.from('saved_items').insert({ user_id: user.id, item_id: itemId });
    if (error) throw formatSupabaseError(error, 'Failed to save item.');
    return true;
  }

  async listMyClaims(): Promise<Array<{ claim: Claim; item: ItemReport }>> {
    const user = await this.getCurrentUser();
    if (!user) throw new Error('Sign in to view your claims.');
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('claims')
      .select('*')
      .eq('claimant_id', user.id)
      .order('created_at', { ascending: false });
    if (error) throw formatSupabaseError(error, 'Failed to load your claims.');

    const rows = (data ?? []) as DbClaimRow[];
    const results = await Promise.all(
      rows.map(async (row) => {
        const [item, signed] = await Promise.all([
          this.getItemById(row.item_id),
          this.signStoragePath('claim-evidence', row.evidence_image_path),
        ]);
        return item ? { claim: mapClaim(row, signed), item } : null;
      }),
    );
    return results.filter((r): r is { claim: Claim; item: ItemReport } => r !== null);
  }

  async listClaimsForReview(): Promise<Array<{ claim: Claim; item: ItemReport }>> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('claims')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw formatSupabaseError(error, 'Failed to load claim review queue.');

    const rows = (data ?? []) as DbClaimRow[];
    const results = await Promise.all(
      rows.map(async (row) => {
        const [item, signed] = await Promise.all([
          this.getItemById(row.item_id),
          this.signStoragePath('claim-evidence', row.evidence_image_path),
        ]);
        return item ? { claim: mapClaim(row, signed), item } : null;
      }),
    );
    return results.filter((r): r is { claim: Claim; item: ItemReport } => r !== null);
  }

  async getClaimsForItem(itemId: string): Promise<Claim[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.from('claims').select('*').eq('item_id', itemId);
    if (error) throw formatSupabaseError(error, 'Failed to inspect claims for item.');
    return Promise.all(
      ((data ?? []) as DbClaimRow[]).map(async (r) =>
        mapClaim(r, await this.signStoragePath('claim-evidence', r.evidence_image_path)),
      ),
    );
  }

  async submitClaim(input: CreateClaimInput): Promise<Claim> {
    const user = await this.getCurrentUser();
    if (!user) throw new Error('Please sign in to submit an ownership claim.');
    assertClientRateLimit(`connected:submitClaim:${user.id}`, 6, 60_000);

    const parsed = validateCreateClaimInput(input);
    if (!parsed.success) {
      throw new Error(Object.values(parsed.fieldErrors)[0] ?? 'Invalid claim submission.');
    }

    const supabase = getSupabaseClient();
    let evidencePath: string | null = null;
    if (input.evidenceFile) {
      const check = validateImageFile(input.evidenceFile);
      if (!check.valid) throw new Error(check.error ?? 'Invalid evidence image.');
      const ext = input.evidenceFile.name.split('.').pop()?.toLowerCase() || 'jpg';
      evidencePath = `${user.id}/${crypto.randomUUID()}.${ext}`;
      const { error: uploadErr } = await supabase.storage
        .from('claim-evidence')
        .upload(evidencePath, input.evidenceFile, { contentType: input.evidenceFile.type, upsert: false });
      if (uploadErr) throw formatSupabaseError(uploadErr, 'Failed to upload private claim evidence.');
    }

    const { data, error } = await supabase.rpc('submit_claim', {
      p_item_id: parsed.data.itemId,
      p_matched_report_id: parsed.data.matchedReportId ?? null,
      p_ownership_statement: parsed.data.ownershipStatement,
      p_identifying_details: parsed.data.identifyingDetails,
      p_evidence_image_path: evidencePath,
    });
    if (error) throw formatSupabaseError(error, 'Unable to submit claim.');

    const row = data as DbClaimRow;
    return mapClaim(row, await this.signStoragePath('claim-evidence', row.evidence_image_path));
  }

  async reviewClaim(input: ReviewClaimInput): Promise<Claim> {
    const parsed = validateReviewClaimInput(input);
    if (!parsed.success) {
      throw new Error(Object.values(parsed.fieldErrors)[0] ?? 'Invalid review parameters.');
    }
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('review_claim', {
      p_claim_id: parsed.data.claimId,
      p_decision: parsed.data.decision,
      p_staff_notes: parsed.data.staffNotes ?? null,
      p_rejection_reason: parsed.data.rejectionReason ?? null,
    });
    if (error) throw formatSupabaseError(error, 'Failed to update claim review.');
    const row = data as DbClaimRow;
    return mapClaim(row, await this.signStoragePath('claim-evidence', row.evidence_image_path));
  }

  async confirmHandover(claimId: string, handoverCode: string): Promise<Claim> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('confirm_handover', {
      p_claim_id: claimId,
      p_handover_code: handoverCode,
    });
    if (error) throw formatSupabaseError(error, 'Failed to confirm handover.');
    const row = data as DbClaimRow;
    return mapClaim(row, await this.signStoragePath('claim-evidence', row.evidence_image_path));
  }

  async closeClaimCase(claimId: string): Promise<Claim> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('close_claim_case', { p_claim_id: claimId });
    if (error) throw formatSupabaseError(error, 'Failed to close claim case.');
    const row = data as DbClaimRow;
    return mapClaim(row, await this.signStoragePath('claim-evidence', row.evidence_image_path));
  }

  async listNotifications(): Promise<NotificationItem[]> {
    const user = await this.getCurrentUser();
    if (!user) return [];
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    if (error) throw formatSupabaseError(error, 'Failed to load notifications.');
    return ((data ?? []) as Array<Record<string, unknown>>).map((n) => ({
      id: String(n.id),
      userId: String(n.user_id),
      title: String(n.title),
      message: String(n.message),
      kind: n.kind as NotificationItem['kind'],
      relatedItemId: (n.related_item_id as string | null) ?? null,
      relatedClaimId: (n.related_claim_id as string | null) ?? null,
      isRead: Boolean(n.is_read),
      createdAt: String(n.created_at),
    }));
  }

  async markNotificationRead(notificationId: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', notificationId);
    if (error) throw formatSupabaseError(error, 'Failed to update notification.');
  }

  async markAllNotificationsRead(): Promise<void> {
    const user = await this.getCurrentUser();
    if (!user) return;
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', user.id)
      .eq('is_read', false);
    if (error) throw formatSupabaseError(error, 'Failed to mark notifications read.');
  }

  async listAuditLogs(): Promise<AuditLogEntry[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    if (error) throw formatSupabaseError(error, 'Failed to load audit logs.');
    return ((data ?? []) as Array<Record<string, unknown>>).map((a) => ({
      id: String(a.id),
      actorId: String(a.actor_id),
      actorName: String(a.actor_name),
      actorRole: a.actor_role as AuditLogEntry['actorRole'],
      action: String(a.action),
      entityType: a.entity_type as AuditLogEntry['entityType'],
      entityId: String(a.entity_id),
      summary: String(a.summary),
      metadata: (a.metadata as AuditLogEntry['metadata']) ?? {},
      createdAt: String(a.created_at),
    }));
  }

  async getAnalyticsSummary(): Promise<AnalyticsSummary> {
    const items = await this.listAllItemsForStaff();
    const claims = await this.listClaimsForReview();
    const visible = items.filter((i) => !i.isHiddenByModeration);
    const openLost = visible.filter((i) => i.kind === 'lost' && ['open', 'matched', 'claim_pending'].includes(i.status)).length;
    const openFound = visible.filter((i) => i.kind === 'found' && ['open', 'matched', 'claim_pending'].includes(i.status)).length;
    const pendingClaims = claims.filter((c) => ['submitted', 'under_review'].includes(c.claim.status)).length;
    const approvedHandovers = claims.filter((c) => c.claim.status === 'approved').length;
    const returnedCount = visible.filter((i) => i.status === 'returned').length;

    const categoryCounts = new Map<ItemReport['category'], number>();
    const zoneCounts = new Map<ItemReport['campusZone'], number>();
    for (const item of visible) {
      categoryCounts.set(item.category, (categoryCounts.get(item.category) ?? 0) + 1);
      zoneCounts.set(item.campusZone, (zoneCounts.get(item.campusZone) ?? 0) + 1);
    }

    return {
      totalItems: visible.length,
      openLost,
      openFound,
      pendingClaims,
      approvedHandovers,
      returnedCount,
      recoveryRatePercent: visible.length ? Math.round((returnedCount / visible.length) * 100) : 0,
      avgResolutionHours: 16,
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
