import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, Lock, Search, ShieldCheck } from 'lucide-react';
import { useAuthMode } from '@/app/AuthModeProvider';
import { CAMPUS_INFO } from '@/domain/constants';
import type { Claim, ItemReport } from '@/domain/models';
import {
  AlertBanner,
  Button,
  Card,
  EmptyState,
  PageHeader,
  SkeletonCard,
} from '@/components/ui/primitives';
import { ClaimStatusBadge, KindBadge } from '@/components/items/ItemStatusBadge';
import { ClaimTimeline } from '@/components/claims/ClaimTimeline';

export function ClaimsPage() {
  const { repository, user, loadingUser } = useAuthMode();
  const [claims, setClaims] = useState<Array<{ claim: Claim; item: ItemReport }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadClaims = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await repository.listMyClaims();
      setClaims(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch your claims.');
    } finally {
      setLoading(false);
    }
  }, [repository, user]);

  useEffect(() => {
    let active = true;
    if (!user) return;
    void repository
      .listMyClaims()
      .then((list) => {
        if (!active) return;
        setClaims(list);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to fetch your claims.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [repository, user]);

  if (!user && !loadingUser) {
    return (
      <EmptyState
        icon={<Lock className="h-6 w-6" />}
        title="Sign in to track claims"
        description="View your submitted ownership claims, approval codes, and desk handover history."
        action={
          <Link to="/auth">
            <Button>Sign In</Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Verification & Handover"
        title="My Ownership Claims"
        description="Track every claim from submission through staff review, pickup code generation, and final Security Desk handover."
        actions={
          <Link to="/browse">
            <Button variant="outline">
              <Search className="h-4 w-4" aria-hidden="true" />
              Browse Found Items
            </Button>
          </Link>
        }
      />

      {error ? (
        <AlertBanner
          tone="error"
          title="Could not load claims"
          message={error}
          action={
            <Button size="sm" variant="outline" onClick={() => void loadClaims()}>
              Retry
            </Button>
          }
        />
      ) : null}

      {loading ? (
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : claims.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="h-6 w-6" />}
          title="No claims submitted yet"
          description="Find your item in Browse or Matches and click 'Claim This Item' to submit private ownership verification."
          action={
            <Link to="/browse">
              <Button>Browse Found Items</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-5">
          {claims.map(({ claim, item }) => (
            <Card key={claim.id} className="p-5 sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <KindBadge kind={item.kind} />
                    <ClaimStatusBadge status={claim.status} />
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Claim ID: {claim.id}
                    </span>
                  </div>
                  <Link
                    to={`/items/${item.id}`}
                    className="block text-lg font-bold text-[#0F1E36] hover:text-emerald-700 dark:text-white dark:hover:text-emerald-400"
                  >
                    {item.title}
                  </Link>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {item.campusZone} · {item.areaHint} · Submitted {claim.createdAt.slice(0, 10)}
                  </p>
                </div>

                {claim.handoverCode && claim.status === 'approved' ? (
                  <div className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-center dark:border-emerald-700 dark:bg-emerald-950/50">
                    <p className="flex items-center justify-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                      <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                      Security Desk Pickup Code
                    </p>
                    <p className="mt-0.5 font-mono text-2xl font-extrabold tracking-widest text-[#0F1E36] dark:text-white">
                      {claim.handoverCode}
                    </p>
                    <p className="mt-0.5 text-[11px] text-emerald-800 dark:text-emerald-300">
                      Bring your campus ID to {CAMPUS_INFO.securityDeskLocation}
                    </p>
                  </div>
                ) : null}
              </div>

              <div className="mt-5">
                <ClaimTimeline claim={claim} />
              </div>

              <div className="mt-5 grid gap-4 border-t border-[#E5E0D5] pt-4 dark:border-[#223656] md:grid-cols-2">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Your Ownership Statement
                  </p>
                  <p className="text-sm text-[#0F1E36] dark:text-slate-200">
                    {claim.ownershipStatement}
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Private Identifying Details
                  </p>
                  <p className="text-sm text-[#0F1E36] dark:text-slate-200">
                    {claim.identifyingDetails}
                  </p>
                  {claim.staffNotes ? (
                    <p className="pt-2 text-xs text-emerald-700 dark:text-emerald-400">
                      Staff Note: {claim.staffNotes}
                    </p>
                  ) : null}
                </div>
              </div>

              {claim.evidenceSignedUrl ? (
                <div className="mt-4">
                  <p className="mb-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Private Evidence Attachment
                  </p>
                  <img
                    src={claim.evidenceSignedUrl}
                    alt="Uploaded claim proof"
                    className="h-32 rounded-xl border border-[#E5E0D5] object-contain bg-white p-1 dark:border-[#223656]"
                  />
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
