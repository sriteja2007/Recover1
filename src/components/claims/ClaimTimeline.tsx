import { CheckCircle2, Circle, XCircle } from 'lucide-react';
import type { Claim } from '@/domain/models';
import { cn } from '@/components/ui/primitives';

const STEPS: Array<{ key: Claim['status']; label: string }> = [
  { key: 'submitted', label: 'Submitted' },
  { key: 'under_review', label: 'Staff Review' },
  { key: 'approved', label: 'Approved' },
  { key: 'handed_over', label: 'Handed Over' },
  { key: 'closed', label: 'Closed' },
];

export function ClaimTimeline({ claim }: { claim: Claim }) {
  if (claim.status === 'rejected') {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
        <div className="flex items-center gap-2 font-semibold">
          <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          Claim Not Approved
        </div>
        {claim.rejectionReason ? <p className="mt-1 opacity-90">{claim.rejectionReason}</p> : null}
      </div>
    );
  }

  const currentIdx = STEPS.findIndex((s) => s.key === claim.status);

  return (
    <ol className="grid grid-cols-2 gap-2 sm:grid-cols-5" aria-label="Claim verification timeline">
      {STEPS.map((step, index) => {
        const completed = index <= currentIdx;
        const active = index === currentIdx;
        return (
          <li
            key={step.key}
            className={cn(
              'flex items-center gap-2 rounded-xl border px-3 py-2 text-xs',
              completed
                ? 'border-emerald-200 bg-emerald-50/80 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                : 'border-[#E5E0D5] bg-[#FAF8F5] text-slate-500 dark:border-[#223656] dark:bg-[#0D1A2E] dark:text-slate-400',
              active && 'ring-1 ring-emerald-500',
            )}
          >
            {completed ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <Circle className="h-4 w-4 shrink-0 opacity-40" aria-hidden="true" />
            )}
            <span className={cn(completed && 'font-semibold')}>{step.label}</span>
          </li>
        );
      })}
    </ol>
  );
}
