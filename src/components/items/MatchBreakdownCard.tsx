import { Link } from 'react-router-dom';
import { Check, Info, Sparkles } from 'lucide-react';
import type { MatchResult } from '@/domain/models';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { ItemStatusBadge, KindBadge } from './ItemStatusBadge';

export function MatchBreakdownCard({
  match,
  onClaimCandidate,
  showClaimButton = true,
}: {
  match: MatchResult;
  onClaimCandidate?: (candidateId: string) => void;
  showClaimButton?: boolean;
}) {
  const factors = [
    { label: 'Category', value: match.breakdown.categoryScore, max: 25 },
    { label: 'Color', value: match.breakdown.colorScore, max: 15 },
    { label: 'Brand', value: match.breakdown.brandScore, max: 15 },
    { label: 'Location', value: match.breakdown.locationScore, max: 15 },
    { label: 'Date', value: match.breakdown.dateScore, max: 15 },
    { label: 'Keywords', value: match.breakdown.descriptionScore, max: 15 },
  ];

  const tone =
    match.confidence === 'High' ? 'emerald' : match.confidence === 'Medium' ? 'amber' : 'neutral';

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={tone}>
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              {match.score}% Match ({match.confidence})
            </Badge>
            <KindBadge kind={match.targetItem.kind} />
            <ItemStatusBadge status={match.targetItem.status} />
          </div>
          <Link
            to={`/items/${match.targetItem.id}`}
            className="block text-base font-bold text-[#0F1E36] hover:text-emerald-700 dark:text-white dark:hover:text-emerald-400"
          >
            {match.targetItem.title}
          </Link>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {match.targetItem.campusZone} ({match.targetItem.areaHint}) · {match.targetItem.eventDate}
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          <Link to={`/items/${match.targetItem.id}`}>
            <Button size="sm" variant="outline">
              View Details
            </Button>
          </Link>
          {showClaimButton &&
          onClaimCandidate &&
          ['open', 'matched', 'claim_pending'].includes(match.targetItem.status) ? (
            <Button size="sm" variant="primary" onClick={() => onClaimCandidate(match.targetItem.id)}>
              Submit Claim
            </Button>
          ) : null}
        </div>
      </div>

      {/* 6-Factor Transparent Score Breakdown */}
      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        {factors.map((f) => {
          const pct = Math.round((f.value / f.max) * 100);
          return (
            <div
              key={f.label}
              className="rounded-xl border border-[#E5E0D5] bg-[#FAF8F5] p-2.5 dark:border-[#223656] dark:bg-[#0D1A2E]"
            >
              <div className="flex items-center justify-between text-[11px] font-medium">
                <span className="text-slate-600 dark:text-slate-300">{f.label}</span>
                <span className="font-bold text-[#0F1E36] dark:text-white">
                  {f.value}/{f.max}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E0D5] dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Matched Evidence */}
      {match.evidence.length > 0 ? (
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700 dark:text-slate-300">
          {match.evidence.map((ev) => (
            <li key={ev} className="inline-flex items-center gap-1">
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              {ev}
            </li>
          ))}
        </ul>
      ) : null}

      <p className="mt-3 flex items-start gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {match.disclaimer}
      </p>
    </Card>
  );
}
