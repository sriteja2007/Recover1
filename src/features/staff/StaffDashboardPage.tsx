import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import * as Tabs from '@radix-ui/react-tabs';
import {
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  PackageCheck,
  ShieldAlert,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useAuthMode } from '@/app/AuthModeProvider';
import type { AnalyticsSummary, AuditLogEntry, Claim, ItemReport } from '@/domain/models';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  SkeletonCard,
  cn,
} from '@/components/ui/primitives';
import { ClaimStatusBadge, ItemStatusBadge, KindBadge } from '@/components/items/ItemStatusBadge';

export function StaffDashboardPage() {
  const { mode, user, repository, switchDemoRole, refreshNotificationsCount } = useAuthMode();

  const [tab, setTab] = useState<'queue' | 'handover' | 'inventory' | 'audit'>('queue');
  const [claims, setClaims] = useState<Array<{ claim: Claim; item: ItemReport }>>([]);
  const [inventory, setInventory] = useState<ItemReport[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  // Per-claim inline action inputs
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [staffNotes, setStaffNotes] = useState<Record<string, string>>({});
  const [handoverInputs, setHandoverInputs] = useState<Record<string, string>>({});
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  const loadStaffWorkspace = useCallback(async () => {
    if (!user || user.role !== 'staff') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [claimsData, itemsData, logsData, statsData] = await Promise.all([
        repository.listClaimsForReview(),
        repository.listAllItemsForStaff(),
        repository.listAuditLogs(),
        repository.getAnalyticsSummary(),
      ]);
      setClaims(claimsData);
      setInventory(itemsData);
      setAuditLogs(logsData);
      setAnalytics(statsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load staff dashboard.');
    } finally {
      setLoading(false);
    }
  }, [repository, user]);

  useEffect(() => {
    let active = true;
    if (!user || user.role !== 'staff') return;
    void Promise.all([
      repository.listClaimsForReview(),
      repository.listAllItemsForStaff(),
      repository.listAuditLogs(),
      repository.getAnalyticsSummary(),
    ])
      .then(([claimsData, itemsData, logsData, statsData]) => {
        if (!active) return;
        setClaims(claimsData);
        setInventory(itemsData);
        setAuditLogs(logsData);
        setAnalytics(statsData);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load staff dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [repository, user]);

  async function handleReview(claimId: string, decision: 'under_review' | 'approved' | 'rejected') {
    setActionBusyId(claimId);
    setError(null);
    setBanner(null);
    try {
      const updated = await repository.reviewClaim({
        claimId,
        decision,
        staffNotes: staffNotes[claimId],
        rejectionReason: rejectReasons[claimId],
      });
      setBanner(
        decision === 'approved'
          ? `Claim approved! Pickup handover code ${updated.handoverCode} issued.`
          : decision === 'rejected'
            ? 'Claim declined and claimant notified.'
            : 'Claim marked Under Review.',
      );
      await loadStaffWorkspace();
      await refreshNotificationsCount();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process review.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleHandover(claimId: string) {
    setActionBusyId(claimId);
    setError(null);
    setBanner(null);
    try {
      const code = handoverInputs[claimId] ?? '';
      await repository.confirmHandover(claimId, code);
      setBanner('Handover verified and item marked Returned!');
      await loadStaffWorkspace();
      await refreshNotificationsCount();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Handover confirmation failed.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleCloseCase(claimId: string) {
    setActionBusyId(claimId);
    setError(null);
    try {
      await repository.closeClaimCase(claimId);
      setBanner('Resolved claim case closed and archived in audit log.');
      await loadStaffWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to close case.');
    } finally {
      setActionBusyId(null);
    }
  }

  async function handleToggleModeration(item: ItemReport) {
    setActionBusyId(item.id);
    setError(null);
    try {
      await repository.moderateItem({
        itemId: item.id,
        hide: !item.isHiddenByModeration,
        reason: item.isHiddenByModeration ? undefined : 'Flagged during campus staff review',
      });
      setBanner(
        item.isHiddenByModeration
          ? `"${item.title}" restored to public browse.`
          : `"${item.title}" hidden from public browse.`,
      );
      await loadStaffWorkspace();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update moderation status.');
    } finally {
      setActionBusyId(null);
    }
  }

  if (!user || user.role !== 'staff') {
    return (
      <EmptyState
        icon={<Lock className="h-6 w-6" />}
        title={mode === 'demo' ? 'Staff Desk View (Simulated Demo Role)' : 'Authorized Staff Only'}
        description={
          mode === 'demo'
            ? 'You are currently exploring Demo Mode as a Student. Switch to the Demo Staff Persona to review claims, verify handovers, moderate inventory, and inspect audit logs.'
            : 'Staff privileges are enforced by PostgreSQL Row-Level Security and cannot be elevated from the browser.'
        }
        action={
          mode === 'demo' ? (
            <Button onClick={() => void switchDemoRole('staff')}>
              <UserCheck className="h-4 w-4" />
              Switch to Demo Staff View
            </Button>
          ) : (
            <Link to="/dashboard">
              <Button variant="outline">Back to Dashboard</Button>
            </Link>
          )
        }
      />
    );
  }

  const pendingQueue = claims.filter((c) => ['submitted', 'under_review'].includes(c.claim.status));
  const handoverQueue = claims.filter((c) => ['approved', 'handed_over'].includes(c.claim.status));

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={mode === 'demo' ? 'Demo Staff Desk' : 'Campus Security & Affairs Desk'}
        title="Staff Review, Handover & Analytics"
        description="Verify ownership evidence, issue pickup codes, confirm physical handovers, moderate reports, and inspect immutable audit logs."
      />

      {banner ? <AlertBanner tone="success" title="Action completed" message={banner} /> : null}
      {error ? <AlertBanner tone="error" title="Operation error" message={error} /> : null}

      {/* Analytics Summary */}
      {analytics ? (
        <section aria-label="Campus recovery analytics" className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-5">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Pending Claim Reviews
              </span>
              <p className="mt-2 text-3xl font-bold text-[#0F1E36] dark:text-white">
                {analytics.pendingClaims}
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                {analytics.approvedHandovers} awaiting physical pickup
              </p>
            </Card>
            <Card className="p-5">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Recovery Rate
              </span>
              <p className="mt-2 text-3xl font-bold text-emerald-700 dark:text-emerald-400">
                {analytics.recoveryRatePercent}%
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                {analytics.returnedCount} of {analytics.totalItems} active/resolved items
              </p>
            </Card>
            <Card className="p-5">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Open Lost vs Found
              </span>
              <p className="mt-2 text-3xl font-bold text-[#0F1E36] dark:text-white">
                {analytics.openLost} / {analytics.openFound}
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                Lost reports vs Found inventory
              </p>
            </Card>
            <Card className="p-5">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Avg Resolution Time
              </span>
              <p className="mt-2 text-3xl font-bold text-[#0F1E36] dark:text-white">
                {analytics.avgResolutionHours}h
              </p>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                From claim submission to desk handover
              </p>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-5">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-bold">
                <BarChart3 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                Hotspot Campus Zones
              </h2>
              <div className="space-y-2.5">
                {analytics.zoneBreakdown.map((z) => (
                  <div key={z.zone} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span>{z.zone}</span>
                      <span className="font-semibold">{z.count}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[#EFEAE0] dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-[#0F1E36] dark:bg-emerald-400"
                        style={{
                          width: `${Math.min(100, Math.round((z.count / Math.max(1, analytics.totalItems)) * 220))}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-5">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-bold">
                <BarChart3 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                Reports by Category
              </h2>
              <div className="space-y-2.5">
                {analytics.categoryBreakdown.slice(0, 6).map((c) => (
                  <div key={c.category} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span>{c.category}</span>
                      <span className="font-semibold">{c.count}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[#EFEAE0] dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400"
                        style={{
                          width: `${Math.min(100, Math.round((c.count / Math.max(1, analytics.totalItems)) * 220))}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </section>
      ) : null}

      {/* Staff Workflows */}
      <Tabs.Root value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <Tabs.List
          aria-label="Staff operations"
          className="flex flex-wrap gap-2 border-b border-[#E5E0D5] pb-3 dark:border-[#223656]"
        >
          {[
            { id: 'queue', label: `Review Queue (${pendingQueue.length})`, icon: ShieldAlert },
            { id: 'handover', label: `Handover Desk (${handoverQueue.length})`, icon: PackageCheck },
            { id: 'inventory', label: `Inventory & Moderation (${inventory.length})`, icon: ClipboardList },
            { id: 'audit', label: `Audit History (${auditLogs.length})`, icon: KeyRound },
          ].map(({ id, label, icon: Icon }) => (
            <Tabs.Trigger
              key={id}
              value={id}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer',
                tab === id
                  ? 'bg-[#0F1E36] text-white dark:bg-emerald-500 dark:text-slate-950'
                  : 'border border-[#E5E0D5] bg-white text-slate-700 hover:bg-[#F3EFE6] dark:border-[#223656] dark:bg-[#111F35] dark:text-slate-200',
              )}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        <Tabs.Content value="queue" className="mt-6 space-y-4">
          {loading ? (
            <SkeletonCard />
          ) : pendingQueue.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="h-5 w-5" />}
              title="All pending claims reviewed"
              description="New ownership claims submitted by students will appear here for verification."
            />
          ) : (
            pendingQueue.map(({ claim, item }) => (
              <Card key={claim.id} className="p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <ClaimStatusBadge status={claim.status} />
                      <KindBadge kind={item.kind} />
                      <Badge tone="neutral">Claimant: {claim.claimantDisplayName}</Badge>
                    </div>
                    <h3 className="mt-2 text-base font-bold text-[#0F1E36] dark:text-white">
                      {item.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {item.campusZone} · {item.areaHint}
                    </p>
                  </div>
                  <Link to={`/items/${item.id}`}>
                    <Button size="sm" variant="outline">
                      Open Item
                    </Button>
                  </Link>
                </div>

                <div className="grid gap-4 rounded-xl border border-[#E5E0D5] bg-[#FAF8F5] p-4 dark:border-[#223656] dark:bg-[#0D1A2E] md:grid-cols-2">
                  <div className="space-y-1.5 text-xs">
                    <p className="font-semibold text-slate-500 dark:text-slate-400">
                      Claimant Proof Statement
                    </p>
                    <p className="text-sm text-[#0F1E36] dark:text-slate-100">
                      {claim.ownershipStatement}
                    </p>
                    <p className="pt-1 font-semibold text-slate-500 dark:text-slate-400">
                      Identifying Details
                    </p>
                    <p className="text-sm text-[#0F1E36] dark:text-slate-100">
                      {claim.identifyingDetails}
                    </p>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    <p className="font-semibold text-amber-800 dark:text-amber-300">
                      Item Private Verification Prompt
                    </p>
                    <p className="text-sm text-[#0F1E36] dark:text-slate-100">
                      {item.verificationPrompt || 'No private prompt recorded on item.'}
                    </p>
                    {claim.evidenceSignedUrl ? (
                      <img
                        src={claim.evidenceSignedUrl}
                        alt="Claimant private evidence"
                        className="mt-2 h-24 rounded-lg border border-[#E5E0D5] object-contain bg-white"
                      />
                    ) : null}
                  </div>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <Input
                    aria-label={`Staff review notes for claim ${claim.id}`}
                    placeholder="Optional staff verification note (e.g., Matched receipt photo)"
                    value={staffNotes[claim.id] ?? ''}
                    onChange={(e) =>
                      setStaffNotes((prev) => ({ ...prev, [claim.id]: e.target.value }))
                    }
                  />
                  <Input
                    aria-label={`Rejection reason for claim ${claim.id}`}
                    placeholder="Rejection reason (required if declining, min 8 chars)"
                    value={rejectReasons[claim.id] ?? ''}
                    onChange={(e) =>
                      setRejectReasons((prev) => ({ ...prev, [claim.id]: e.target.value }))
                    }
                  />
                </div>

                <div className="flex flex-wrap justify-end gap-2">
                  {claim.status === 'submitted' ? (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={actionBusyId === claim.id}
                      onClick={() => void handleReview(claim.id, 'under_review')}
                    >
                      Mark Under Review
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={actionBusyId === claim.id}
                    onClick={() => void handleReview(claim.id, 'rejected')}
                  >
                    <XCircle className="h-4 w-4" />
                    Decline Claim
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={actionBusyId === claim.id}
                    onClick={() => void handleReview(claim.id, 'approved')}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Approve &amp; Issue Pickup Code
                  </Button>
                </div>
              </Card>
            ))
          )}
        </Tabs.Content>

        <Tabs.Content value="handover" className="mt-6 space-y-4">
          {handoverQueue.length === 0 ? (
            <EmptyState
              icon={<PackageCheck className="h-5 w-5" />}
              title="No active handovers awaiting desk pickup"
              description="Approved claims appear here with their 6-character pickup verification code."
            />
          ) : (
            handoverQueue.map(({ claim, item }) => (
              <Card key={claim.id} className="p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <ClaimStatusBadge status={claim.status} />
                      <ItemStatusBadge status={item.status} />
                      <Badge tone="neutral">Claimant: {claim.claimantDisplayName}</Badge>
                    </div>
                    <h3 className="mt-1.5 text-base font-bold text-[#0F1E36] dark:text-white">
                      {item.title}
                    </h3>
                  </div>
                  {claim.handoverCode ? (
                    <Badge tone="emerald" className="font-mono text-xs font-bold">
                      Issued Code: {claim.handoverCode}
                    </Badge>
                  ) : null}
                </div>

                {claim.status === 'approved' ? (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <Input
                      aria-label={`Enter handover code for ${item.title}`}
                      placeholder={`Enter 6-char pickup code (e.g. ${claim.handoverCode})`}
                      value={handoverInputs[claim.id] ?? ''}
                      onChange={(e) =>
                        setHandoverInputs((prev) => ({ ...prev, [claim.id]: e.target.value }))
                      }
                      className="sm:max-w-xs font-mono uppercase"
                    />
                    <Button
                      disabled={actionBusyId === claim.id}
                      onClick={() => void handleHandover(claim.id)}
                    >
                      <PackageCheck className="h-4 w-4" />
                      Confirm Handover &amp; Mark Returned
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-emerald-700 dark:text-emerald-400">
                      Item handed over on {claim.handedOverAt?.slice(0, 10)}. Finalize to close the case.
                    </p>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={actionBusyId === claim.id}
                      onClick={() => void handleCloseCase(claim.id)}
                    >
                      Close Case
                    </Button>
                  </div>
                )}
              </Card>
            ))
          )}
        </Tabs.Content>

        <Tabs.Content value="inventory" className="mt-6 space-y-3">
          {inventory.map((item) => (
            <Card
              key={item.id}
              className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <KindBadge kind={item.kind} />
                  <ItemStatusBadge status={item.status} />
                  {item.isHiddenByModeration ? <Badge tone="rose">Hidden by Moderation</Badge> : null}
                </div>
                <Link
                  to={`/items/${item.id}`}
                  className="block text-sm font-bold text-[#0F1E36] hover:underline dark:text-white"
                >
                  {item.title}
                </Link>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {item.campusZone} · Reported by {item.reporterDisplayName} ({item.eventDate})
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={actionBusyId === item.id}
                onClick={() => void handleToggleModeration(item)}
              >
                {item.isHiddenByModeration ? (
                  <>
                    <Eye className="h-4 w-4" />
                    Restore Public View
                  </>
                ) : (
                  <>
                    <EyeOff className="h-4 w-4" />
                    Hide Report
                  </>
                )}
              </Button>
            </Card>
          ))}
        </Tabs.Content>

        <Tabs.Content value="audit" className="mt-6">
          <Card className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5E0D5] bg-[#FAF8F5] text-slate-600 dark:border-[#223656] dark:bg-[#0D1A2E] dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3 font-semibold">Timestamp</th>
                  <th className="px-4 py-3 font-semibold">Actor</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E0D5] dark:divide-[#223656]">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-slate-500">
                      {log.createdAt.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold">
                      {log.actorName} ({log.actorRole})
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <Badge tone="neutral">{log.action}</Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}
