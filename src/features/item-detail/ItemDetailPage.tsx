import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Archive,
  ArrowLeft,
  Bookmark,
  Calendar,
  Lock,
  MapPin,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { useAuthMode } from '@/app/AuthModeProvider';
import type { Claim, ItemReport, MatchResult } from '@/domain/models';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  EmptyState,
  SkeletonCard,
} from '@/components/ui/primitives';
import { ClaimStatusBadge, ItemStatusBadge, KindBadge } from '@/components/items/ItemStatusBadge';
import { MatchBreakdownCard } from '@/components/items/MatchBreakdownCard';
import { ClaimSubmissionModal } from '@/components/claims/ClaimSubmissionModal';

export function ItemDetailPage() {
  const { itemId } = useParams<{ itemId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { repository, user, refreshNotificationsCount } = useAuthMode();

  const [item, setItem] = useState<ItemReport | null>(null);
  const [matches, setMatches] = useState<MatchResult[]>([]);
  const [myItems, setMyItems] = useState<ItemReport[]>([]);
  const [itemClaims, setItemClaims] = useState<Claim[]>([]);
  const [isSaved, setIsSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [claimModalOpen, setClaimModalOpen] = useState(false);
  const [claimTargetItem, setClaimTargetItem] = useState<ItemReport | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(
    (location.state as { newlyCreated?: boolean } | null)?.newlyCreated
      ? 'Report published! Review ranked matches below or track updates in your dashboard.'
      : null,
  );

  const loadItem = useCallback(async () => {
    if (!itemId) return;
    setLoading(true);
    setError(null);
    try {
      const found = await repository.getItemById(itemId);
      setItem(found);
      if (found) {
        const [matchList, savedIds, mine, claims] = await Promise.all([
          repository.getMatchesForItem(found.id),
          user ? repository.listSavedItemIds() : Promise.resolve([]),
          user ? repository.listMyItems() : Promise.resolve([]),
          user ? repository.getClaimsForItem(found.id) : Promise.resolve([]),
        ]);
        setMatches(matchList);
        setIsSaved(savedIds.includes(found.id));
        setMyItems(mine);
        setItemClaims(claims);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load item details.');
    } finally {
      setLoading(false);
    }
  }, [itemId, repository, user]);

  useEffect(() => {
    let active = true;
    if (!itemId) return;
    void (async () => {
      try {
        const found = await repository.getItemById(itemId);
        if (!active) return;
        setItem(found);
        setError(null);
        if (found) {
          const [matchList, savedIds, mine, claims] = await Promise.all([
            repository.getMatchesForItem(found.id),
            user ? repository.listSavedItemIds() : Promise.resolve([]),
            user ? repository.listMyItems() : Promise.resolve([]),
            user ? repository.getClaimsForItem(found.id) : Promise.resolve([]),
          ]);
          if (!active) return;
          setMatches(matchList);
          setIsSaved(savedIds.includes(found.id));
          setMyItems(mine);
          setItemClaims(claims);
        }
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load item details.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [itemId, repository, user]);

  async function handleToggleSave() {
    if (!item || !user) return;
    const next = await repository.toggleSaveItem(item.id);
    setIsSaved(next);
  }

  async function handleArchive() {
    if (!item) return;
    await repository.archiveItem(item.id);
    setFeedbackBanner('Your report has been archived.');
    await loadItem();
  }

  async function handleClaimSubmit(payload: {
    itemId: string;
    matchedReportId: string | null;
    ownershipStatement: string;
    identifyingDetails: string;
    evidenceFile: File | null;
    evidencePreviewDataUrl: string | null;
  }) {
    await repository.submitClaim(payload);
    await refreshNotificationsCount();
    setFeedbackBanner(
      'Ownership claim submitted for staff verification! Track progress in the Claims tab.',
    );
    await loadItem();
  }

  async function openClaimForCandidate(candidateId: string) {
    const candidate = await repository.getItemById(candidateId);
    if (candidate) {
      setClaimTargetItem(candidate);
      setClaimModalOpen(true);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (error) {
    return (
      <AlertBanner
        tone="error"
        title="Could not load item"
        message={error}
        action={
          <Button size="sm" variant="outline" onClick={() => void loadItem()}>
            Retry
          </Button>
        }
      />
    );
  }

  if (!item) {
    return (
      <EmptyState
        icon={<ShieldCheck className="h-6 w-6" />}
        title="Item report not found"
        description="This item may have been archived, removed by moderation, or does not exist."
        action={
          <Link to="/browse">
            <Button>Back to Browse</Button>
          </Link>
        }
      />
    );
  }

  const isOwner = user?.id === item.reporterId;
  const myExistingActiveClaim = itemClaims.find(
    (c) => c.claimantId === user?.id && !['rejected'].includes(c.status),
  );
  const canSubmitClaim =
    Boolean(user) &&
    !isOwner &&
    ['open', 'matched', 'claim_pending'].includes(item.status) &&
    !myExistingActiveClaim;

  const oppositeUserReports = myItems.filter(
    (m) => m.kind !== (claimTargetItem?.kind ?? item.kind) && m.status !== 'archived',
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0F1E36] hover:text-emerald-700 dark:text-slate-200 dark:hover:text-emerald-400 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {user ? (
            <Button variant="outline" size="sm" onClick={() => void handleToggleSave()}>
              <Bookmark className={`h-4 w-4 ${isSaved ? 'fill-emerald-600 text-emerald-600' : ''}`} />
              {isSaved ? 'Saved' : 'Save Item'}
            </Button>
          ) : null}
          {isOwner && ['open', 'matched'].includes(item.status) ? (
            <Button variant="outline" size="sm" onClick={() => void handleArchive()}>
              <Archive className="h-4 w-4" aria-hidden="true" />
              Archive Report
            </Button>
          ) : null}
        </div>
      </div>

      {feedbackBanner ? (
        <AlertBanner
          tone="success"
          title="Updated"
          message={feedbackBanner}
          action={
            <Link to="/claims">
              <Button size="sm" variant="outline">
                View Claims
              </Button>
            </Link>
          }
        />
      ) : null}

      {/* Main Item Card */}
      <Card className="overflow-hidden">
        <div className="grid gap-6 p-5 sm:p-7 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-5">
            <div className="overflow-hidden rounded-2xl border border-[#E5E0D5] bg-[#FAF8F5] dark:border-[#223656] dark:bg-[#0D1A2E]">
              {item.imageUrl ? (
                <img
                  src={item.imageUrl}
                  alt={item.title}
                  className="h-64 w-full object-contain sm:h-72"
                />
              ) : null}
            </div>
          </div>

          <div className="min-w-0 flex flex-col justify-between space-y-5 lg:col-span-7">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <KindBadge kind={item.kind} />
                <ItemStatusBadge status={item.status} />
                <Badge tone="neutral">{item.category}</Badge>
              </div>

              <h1 className="text-2xl font-bold tracking-tight text-[#0F1E36] dark:text-white sm:text-3xl">
                {item.title}
              </h1>

              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {item.description}
              </p>

              <dl className="grid grid-cols-2 gap-3 pt-2 sm:grid-cols-4">
                <div className="rounded-xl border border-[#E5E0D5] bg-[#FAF8F5] p-3 dark:border-[#223656] dark:bg-[#0D1A2E]">
                  <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Brand</dt>
                  <dd className="mt-0.5 text-sm font-semibold">{item.brand}</dd>
                </div>
                <div className="rounded-xl border border-[#E5E0D5] bg-[#FAF8F5] p-3 dark:border-[#223656] dark:bg-[#0D1A2E]">
                  <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Color</dt>
                  <dd className="mt-0.5 text-sm font-semibold">{item.color}</dd>
                </div>
                <div className="rounded-xl border border-[#E5E0D5] bg-[#FAF8F5] p-3 dark:border-[#223656] dark:bg-[#0D1A2E]">
                  <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Campus Zone
                  </dt>
                  <dd className="mt-0.5 flex items-center gap-1 text-xs font-semibold">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    {item.campusZone}
                  </dd>
                </div>
                <div className="rounded-xl border border-[#E5E0D5] bg-[#FAF8F5] p-3 dark:border-[#223656] dark:bg-[#0D1A2E]">
                  <dt className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Date</dt>
                  <dd className="mt-0.5 flex items-center gap-1 text-xs font-semibold">
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    {item.eventDate}
                  </dd>
                </div>
              </dl>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  Area hint: <strong>{item.areaHint}</strong>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  Reported by: <strong>{item.reporterDisplayName}</strong>
                </span>
              </div>

              {/* Private Verification Prompt (ONLY shown to owner or staff) */}
              {item.verificationPrompt ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    Private Verification Note (Hidden from public browse)
                  </p>
                  <p className="mt-1">{item.verificationPrompt}</p>
                </div>
              ) : null}
            </div>

            {/* Claim Action Area */}
            <div className="border-t border-[#E5E0D5] pt-4 dark:border-[#223656]">
              {myExistingActiveClaim ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-800 dark:bg-emerald-950/30">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-emerald-950 dark:text-emerald-200">
                        Your Claim Status:
                      </span>
                      <ClaimStatusBadge status={myExistingActiveClaim.status} />
                    </div>
                    {myExistingActiveClaim.handoverCode ? (
                      <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                        Handover Code: {myExistingActiveClaim.handoverCode}
                      </p>
                    ) : null}
                  </div>
                  <Link to="/claims">
                    <Button size="sm" variant="outline">
                      Track Claim
                    </Button>
                  </Link>
                </div>
              ) : canSubmitClaim ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {item.kind === 'found'
                      ? 'Believe this belongs to you? Submit private proof for staff verification.'
                      : 'Found this item or matching it? Submit verification details for the Security Desk.'}
                  </p>
                  <Button
                    onClick={() => {
                      setClaimTargetItem(item);
                      setClaimModalOpen(true);
                    }}
                  >
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    Claim This Item
                  </Button>
                </div>
              ) : !user ? (
                <Link to="/auth">
                  <Button variant="secondary">Sign In to Submit a Claim</Button>
                </Link>
              ) : isOwner ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  This is your own report. Review potential matches below or submit a claim on a
                  matching found item.
                </p>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  This item is currently <strong>{item.status.replace(/_/g, ' ')}</strong> and not
                  accepting new claims.
                </p>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* Matched Candidates */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-[#0F1E36] dark:text-white">
              <Sparkles className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              Ranked Match Candidates ({matches.length})
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Opposite-kind reports scored across category, color, brand, campus proximity, date, and
              keywords.
            </p>
          </div>
        </div>

        {matches.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="h-5 w-5" />}
            title="No candidate matches above threshold yet"
            description="New lost and found reports are scored automatically as soon as they are submitted."
          />
        ) : (
          <div className="space-y-4">
            {matches.map((match) => (
              <MatchBreakdownCard
                key={match.targetItem.id}
                match={match}
                showClaimButton={Boolean(user) && match.targetItem.reporterId !== user?.id}
                onClaimCandidate={(candidateId) => void openClaimForCandidate(candidateId)}
              />
            ))}
          </div>
        )}
      </section>

      {claimTargetItem ? (
        <ClaimSubmissionModal
          open={claimModalOpen}
          onOpenChange={setClaimModalOpen}
          item={claimTargetItem}
          myOppositeItems={oppositeUserReports}
          onSubmit={handleClaimSubmit}
        />
      ) : null}
    </div>
  );
}
