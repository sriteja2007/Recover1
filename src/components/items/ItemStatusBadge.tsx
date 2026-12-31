import { Badge } from '@/components/ui/primitives';
import type { ClaimStatus, ItemStatus, ReportKind } from '@/domain/models';

export function KindBadge({ kind }: { kind: ReportKind }) {
  return (
    <Badge tone={kind === 'lost' ? 'amber' : 'emerald'}>
      {kind === 'lost' ? 'Lost Report' : 'Found Item'}
    </Badge>
  );
}

export function ItemStatusBadge({ status }: { status: ItemStatus }) {
  const map: Record<ItemStatus, { label: string; tone: 'sky' | 'emerald' | 'amber' | 'navy' | 'neutral' }> = {
    open: { label: 'Open', tone: 'sky' },
    matched: { label: 'Matched', tone: 'emerald' },
    claim_pending: { label: 'Claim Pending', tone: 'amber' },
    approved_for_handover: { label: 'Ready for Pickup', tone: 'navy' },
    returned: { label: 'Returned', tone: 'emerald' },
    archived: { label: 'Archived', tone: 'neutral' },
  };
  const cfg = map[status];
  return <Badge tone={cfg.tone}>{cfg.label}</Badge>;
}

export function ClaimStatusBadge({ status }: { status: ClaimStatus }) {
  const map: Record<ClaimStatus, { label: string; tone: 'sky' | 'amber' | 'emerald' | 'rose' | 'navy' | 'neutral' }> = {
    submitted: { label: 'Submitted', tone: 'sky' },
    under_review: { label: 'Under Review', tone: 'amber' },
    approved: { label: 'Approved', tone: 'emerald' },
    rejected: { label: 'Not Approved', tone: 'rose' },
    handed_over: { label: 'Handed Over', tone: 'navy' },
    closed: { label: 'Closed', tone: 'neutral' },
  };
  const cfg = map[status];
  return <Badge tone={cfg.tone}>{cfg.label}</Badge>;
}
