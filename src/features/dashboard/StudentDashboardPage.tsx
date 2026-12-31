import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  FilePlus2,
  FolderSearch,
  PackageCheck,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuthMode } from '@/app/AuthModeProvider';
import type { Claim, ItemReport, MatchResult } from '@/domain/models';
import {
  AlertBanner,
  Button,
  Card,
  EmptyState,
  PageHeader,
  SkeletonCard,
} from '@/components/ui/primitives';
import { ClaimStatusBadge, ItemStatusBadge, KindBadge } from '@/components/items/ItemStatusBadge';
import { MatchBreakdownCard } from '@/components/items/MatchBreakdownCard';

export function StudentDashboardPage() {
  const { repository, user, loadingUser, mode } = useAuthMode();
  const [myItems, setMyItems] = useState<ItemReport[]>([]);
  const [myClaims, setMyClaims] = useState<Array<{ claim: Claim; item: ItemReport }>>([]);
  const [recentMatches, setRecentMatches] = useState<
    Array<{ myItem: ItemReport; topMatch: MatchResult }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [itemsRes, claimsRes, matchesRes] = await Promise.all([
        repository.listMyItems(),
        repository.listMyClaims(),
        repository.getRecentMatchesForCurrentUser(),
      ]);
      setMyItems(itemsRes);
      setMyClaims(claimsRes);
      setRecentMatches(matchesRes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, [repository, user]);

  useEffect(() => {
    let active = true;
    if (!user) {
      return;
    }
    void Promise.all([
      repository.listMyItems(),
      repository.listMyClaims(),
      repository.getRecentMatchesForCurrentUser(),
    ])
      .then(([itemsRes, claimsRes, matchesRes]) => {
        if (!active) return;
        setMyItems(itemsRes);
        setMyClaims(claimsRes);
        setRecentMatches(matchesRes);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load dashboard data.');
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
        icon={<ShieldCheck className="h-6 w-6" />}
        title="Sign in required for Connected Mode"
        description="Sign in with your campus account to view your personal reports, matches, and claim statuses, or switch to Demo Mode to explore immediately."
        action={
          <Link to="/auth">
            <Button>Go to Sign In</Button>
          </Link>
        }
      />
    );
  }

  const activeClaimsCount = myClaims.filter(
    (c) => !['rejected', 'closed'].includes(c.claim.status),
  ).length;
  const returnedCount =
    myItems.filter((i) => i.status === 'returned').length +
    myClaims.filter((c) => ['handed_over', 'closed'].includes(c.claim.status)).length;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={mode === 'demo' ? 'Demo Student Workspace' : 'Campus Dashboard'}
        title={`Welcome back, ${user?.displayName ?? 'Student'}`}
        description="Track your lost or found reports, inspect transparent candidate matches, and follow claim verification steps."
        actions={
          <>
            <Link to="/browse">
              <Button variant="outline">
                <Search className="h-4 w-4" aria-hidden="true" />
                Browse Items
              </Button>
            </Link>
            <Link to="/report">
              <Button>
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                Report Lost / Found
              </Button>
            </Link>
          </>
        }
      />

      {error ? (
        <AlertBanner
          tone="error"
          title="Could not load dashboard"
          message={error}
          action={
            <Button size="sm" variant="outline" onClick={() => void loadDashboard()}>
              Retry
            </Button>
          }
        />
      ) : null}

      {/* KPI Cards */}
      <section aria-label="Personal summary metrics" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: 'My Reports',
            value: myItems.length,
            sub: `${myItems.filter((i) => i.status !== 'returned' && i.status !== 'archived').length} active`,
            icon: FolderSearch,
          },
          {
            label: 'Recent Matches',
            value: recentMatches.length,
            sub: 'Ranked by 6-factor overlap',
            icon: Sparkles,
          },
          {
            label: 'Active Claims',
            value: activeClaimsCount,
            sub: `${myClaims.length} total submitted`,
            icon: ShieldCheck,
          },
          {
            label: 'Resolved / Returned',
            value: returnedCount,
            sub: 'Verified Security Desk handovers',
            icon: PackageCheck,
          },
        ].map((kpi) => (
          <Card key={kpi.label} className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {kpi.label}
              </span>
              <kpi.icon className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            </div>
            <p className="mt-2 text-3xl font-bold text-[#0F1E36] dark:text-white">
              {loading ? '—' : kpi.value}
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{kpi.sub}</p>
          </Card>
        ))}
      </section>

      {/* Recent Matches */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#0F1E36] dark:text-white">
              Recent Matches for Your Reports
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Top opposite-kind campus candidates ranked automatically without paid AI APIs.
            </p>
          </div>
          <Link to="/browse" className="text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400">
            Browse all &rarr;
          </Link>
        </div>

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : recentMatches.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="h-5 w-5" />}
            title="No high-confidence matches yet"
            description="When a matching lost or found report appears on campus, it will be ranked and explained here."
            action={
              <Link to="/report">
                <Button size="sm">Create a Report</Button>
              </Link>
            }
          />
        ) : (
          <div className="space-y-4">
            {recentMatches.map(({ myItem, topMatch }) => (
              <div key={myItem.id} className="space-y-2">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  Match candidate for your {myItem.kind} report:{' '}
                  <Link to={`/items/${myItem.id}`} className="text-[#0F1E36] underline dark:text-white">
                    {myItem.title}
                  </Link>
                </p>
                <MatchBreakdownCard match={topMatch} showClaimButton={false} />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Personal Reports & Claim Statuses */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-[#0F1E36] dark:text-white">My Recent Reports</h2>
            <Link to="/activity?tab=history" className="text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400">
              Full history &rarr;
            </Link>
          </div>
          {myItems.length === 0 ? (
            <p className="text-sm text-slate-600 dark:text-slate-400">
              You have not filed any lost or found reports yet.
            </p>
          ) : (
            <ul className="space-y-3">
              {myItems.slice(0, 4).map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-2 rounded-xl border border-[#E5E0D5] bg-[#FAF8F5] p-3 dark:border-[#223656] dark:bg-[#0D1A2E] sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/items/${item.id}`}
                      className="block truncate text-sm font-semibold text-[#0F1E36] hover:underline dark:text-white"
                    >
                      {item.title}
                    </Link>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {item.campusZone} · {item.eventDate}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <KindBadge kind={item.kind} />
                    <ItemStatusBadge status={item.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold text-[#0F1E36] dark:text-white">My Claim Statuses</h2>
            <Link to="/claims" className="text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400">
              Track all claims &rarr;
            </Link>
          </div>
          {myClaims.length === 0 ? (
            <p className="text-sm text-slate-600 dark:text-slate-400">
              No ownership claims submitted yet. Open any found item to submit proof.
            </p>
          ) : (
            <ul className="space-y-3">
              {myClaims.slice(0, 4).map(({ claim, item }) => (
                <li
                  key={claim.id}
                  className="flex flex-col gap-2 rounded-xl border border-[#E5E0D5] bg-[#FAF8F5] p-3 dark:border-[#223656] dark:bg-[#0D1A2E] sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/items/${item.id}`}
                      className="block truncate text-sm font-semibold text-[#0F1E36] hover:underline dark:text-white"
                    >
                      {item.title}
                    </Link>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {claim.handoverCode ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-3 w-3" />
                          Pickup Code: {claim.handoverCode}
                        </span>
                      ) : (
                        `Submitted ${claim.createdAt.slice(0, 10)}`
                      )}
                    </p>
                  </div>
                  <ClaimStatusBadge status={claim.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
