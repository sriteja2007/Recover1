import type {
  AnalyticsSummary,
  AppMode,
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
} from './models';

export interface AuthSessionState {
  mode: AppMode;
  isConfigured: boolean;
  user: UserProfile | null;
  isSimulatedRoleSwitcherAvailable: boolean;
}

export interface SignInCredentials {
  email: string;
  password: string;
}

export interface SignUpCredentials extends SignInCredentials {
  fullName: string;
  department: string;
}

export interface ICampusRecoverRepository {
  readonly mode: AppMode;

  // Auth & Profile
  getCurrentUser(): Promise<UserProfile | null>;
  signIn?(credentials: SignInCredentials): Promise<UserProfile>;
  signUp?(credentials: SignUpCredentials): Promise<UserProfile>;
  signOut(): Promise<void>;
  switchDemoRole?(role: UserRole): Promise<UserProfile>;
  resetDemoData?(): Promise<void>;

  // Items
  listItems(filters?: ItemFilterParams): Promise<PaginatedResult<ItemReport>>;
  listMyItems(): Promise<ItemReport[]>;
  listAllItemsForStaff(): Promise<ItemReport[]>;
  getItemById(itemId: string): Promise<ItemReport | null>;
  createItem(input: CreateItemInput): Promise<ItemReport>;
  updateItem(itemId: string, input: UpdateItemInput): Promise<ItemReport>;
  archiveItem(itemId: string): Promise<ItemReport>;
  moderateItem(input: ModerateItemInput): Promise<ItemReport>;

  // Matching
  getMatchesForItem(itemId: string): Promise<MatchResult[]>;
  getRecentMatchesForCurrentUser(): Promise<Array<{ myItem: ItemReport; topMatch: MatchResult }>>;

  // Saved Items
  listSavedItemIds(): Promise<string[]>;
  toggleSaveItem(itemId: string): Promise<boolean>;

  // Claims
  listMyClaims(): Promise<Array<{ claim: Claim; item: ItemReport }>>;
  listClaimsForReview(): Promise<Array<{ claim: Claim; item: ItemReport }>>;
  getClaimsForItem(itemId: string): Promise<Claim[]>;
  submitClaim(input: CreateClaimInput): Promise<Claim>;
  reviewClaim(input: ReviewClaimInput): Promise<Claim>;
  confirmHandover(claimId: string, handoverCode: string): Promise<Claim>;
  closeClaimCase(claimId: string): Promise<Claim>;

  // Notifications
  listNotifications(): Promise<NotificationItem[]>;
  markNotificationRead(notificationId: string): Promise<void>;
  markAllNotificationsRead(): Promise<void>;

  // Staff Audit & Analytics
  listAuditLogs(): Promise<AuditLogEntry[]>;
  getAnalyticsSummary(): Promise<AnalyticsSummary>;
}
