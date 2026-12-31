import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  FileSearch,
  Lock,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { useAuthMode } from '@/app/AuthModeProvider';
import { createInitialDemoState } from '@/data/demoSeed';
import { computePairwiseMatch } from '@/domain/matching';
import { CAMPUS_INFO } from '@/domain/constants';
import { Badge, Button, Card, cn } from '@/components/ui/primitives';
import { ItemStatusBadge, KindBadge } from '@/components/items/ItemStatusBadge';

export function LandingPage() {
  const navigate = useNavigate();
  const { mode, switchAppMode } = useAuthMode();
  const seed = useMemo(() => createInitialDemoState(), []);

  const previewCases = useMemo(
    () => [
      {
        id: 'sony',
        label: 'Sony XM4 · Central Library',
        lost: seed.items.find((i) => i.id === 'item-lost-sony-xm4')!,
        found: seed.items.find((i) => i.id === 'item-found-sony-xm4')!,
      },
      {
        id: 'wildcraft',
        label: 'Wildcraft Bag · Academic Block',
        lost: seed.items.find((i) => i.id === 'item-lost-wildcraft-bag')!,
        found: seed.items.find((i) => i.id === 'item-found-wildcraft-bag')!,
      },
      {
        id: 'boat',
        label: 'boAt Airdopes · Hostel ↔ Mess',
        lost: seed.items.find((i) => i.id === 'item-lost-boat-airdopes')!,
        found: seed.items.find((i) => i.id === 'item-found-boat-airdopes')!,
      },
    ],
    [seed],
  );

  const [selectedCaseId, setSelectedCaseId] = useState(previewCases[0].id);
  const [previewSide, setPreviewSide] = useState<'found' | 'lost'>('found');
  const activeCase = previewCases.find((c) => c.id === selectedCaseId) ?? previewCases[0];
  const liveMatch = useMemo(
    () => computePairwiseMatch(activeCase.lost, activeCase.found),
    [activeCase],
  );
  const activePreviewItem = previewSide === 'found' ? activeCase.found : activeCase.lost;

  async function handleExploreDemo() {
    if (mode !== 'demo') {
      await switchAppMode('demo');
    }
    navigate('/dashboard');
  }

  return (
    <div className="space-y-16 pb-16">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-[#E5E0D5] bg-gradient-to-b from-[#FAF8F5] via-[#FAF8F5] to-[#F3EFE6] dark:border-[#223656] dark:from-[#091322] dark:via-[#0D1A2E] dark:to-[#0F1E36]">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:items-center lg:py-20">
          <div className="min-w-0 space-y-6 lg:col-span-6">
            <Badge tone="emerald" className="px-3 py-1 text-xs">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              Built for {CAMPUS_INFO.name}
            </Badge>

            <h1 className="text-3xl font-extrabold tracking-tight text-[#0F1E36] dark:text-white sm:text-5xl sm:leading-[1.1]">
              Lost on campus.{' '}
              <span className="text-emerald-700 dark:text-emerald-400">
                Matched transparently.
              </span>{' '}
              Returned securely.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300">
              CampusRecover replaces scattered WhatsApp forwards and paper registers with structured
              lost-and-found reporting, explainable 6-factor matching, private proof verification,
              and staff-approved Security Desk handovers.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <Button size="lg" onClick={() => void handleExploreDemo()}>
                Explore Demo
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Link to="/browse">
                <Button size="lg" variant="outline">
                  Browse Campus Items
                </Button>
              </Link>
              <Link to="/report">
                <Button size="lg" variant="ghost">
                  Report Lost / Found
                </Button>
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-3 pt-2 sm:max-w-md">
              <div className="rounded-xl border border-[#E5E0D5] bg-white/80 p-3 dark:border-[#223656] dark:bg-[#111F35]">
                <p className="text-lg font-bold text-[#0F1E36] dark:text-white">6-Factor</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Explainable Ranking</p>
              </div>
              <div className="rounded-xl border border-[#E5E0D5] bg-white/80 p-3 dark:border-[#223656] dark:bg-[#111F35]">
                <p className="text-lg font-bold text-[#0F1E36] dark:text-white">Zero Keys</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Instant Demo Ready</p>
              </div>
              <div className="rounded-xl border border-[#E5E0D5] bg-white/80 p-3 dark:border-[#223656] dark:bg-[#111F35]">
                <p className="text-lg font-bold text-[#0F1E36] dark:text-white">RLS + Staff</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">Verified Handover</p>
              </div>
            </div>
          </div>

          {/* Interactive Product Preview */}
          <div className="min-w-0 lg:col-span-6">
            <Card className="overflow-hidden border-[#D9D2C5] shadow-xl dark:border-[#2A4166]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E0D5] bg-[#0F1E36] px-4 py-3 text-white dark:border-[#223656]">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <Sparkles className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                  Interactive Match Engine Preview
                </div>
                <div className="flex flex-wrap gap-1">
                  {previewCases.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedCaseId(c.id)}
                      className={cn(
                        'rounded-lg px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                        selectedCaseId === c.id
                          ? 'bg-emerald-500 text-slate-950 font-semibold'
                          : 'bg-white/10 text-slate-200 hover:bg-white/20',
                      )}
                    >
                      {c.label.split(' · ')[0]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4 p-5">
                <div className="flex items-center justify-between gap-2">
                  <div
                    role="group"
                    aria-label="Preview lost or found report"
                    className="inline-flex rounded-xl border border-[#E5E0D5] bg-[#FAF8F5] p-1 dark:border-[#223656] dark:bg-[#0D1A2E]"
                  >
                    <button
                      type="button"
                      onClick={() => setPreviewSide('found')}
                      className={cn(
                        'rounded-lg px-3 py-1 text-xs font-semibold cursor-pointer',
                        previewSide === 'found'
                          ? 'bg-[#0F1E36] text-white dark:bg-emerald-500 dark:text-slate-950'
                          : 'text-slate-600 dark:text-slate-300',
                      )}
                    >
                      Found Report
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewSide('lost')}
                      className={cn(
                        'rounded-lg px-3 py-1 text-xs font-semibold cursor-pointer',
                        previewSide === 'lost'
                          ? 'bg-[#0F1E36] text-white dark:bg-emerald-500 dark:text-slate-950'
                          : 'text-slate-600 dark:text-slate-300',
                      )}
                    >
                      Lost Report
                    </button>
                  </div>

                  <Badge tone="emerald" className="text-xs font-bold">
                    {liveMatch.score}% Similarity ({liveMatch.confidence})
                  </Badge>
                </div>

                <div className="flex flex-col gap-4 rounded-xl border border-[#E5E0D5] bg-[#FAF8F5] p-4 dark:border-[#223656] dark:bg-[#0D1A2E] sm:flex-row">
                  {activePreviewItem.imageUrl ? (
                    <img
                      src={activePreviewItem.imageUrl}
                      alt={activePreviewItem.title}
                      className="h-24 w-full rounded-xl object-cover sm:w-32 shrink-0"
                    />
                  ) : null}
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap gap-1.5">
                      <KindBadge kind={activePreviewItem.kind} />
                      <ItemStatusBadge status={activePreviewItem.status} />
                    </div>
                    <h2 className="text-sm font-bold text-[#0F1E36] dark:text-white">
                      {activePreviewItem.title}
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {activePreviewItem.campusZone} · {activePreviewItem.areaHint}
                    </p>
                  </div>
                </div>

                {/* Live 6-factor breakdown */}
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {[
                    { k: 'Category', v: liveMatch.breakdown.categoryScore, m: 25 },
                    { k: 'Color', v: liveMatch.breakdown.colorScore, m: 15 },
                    { k: 'Brand', v: liveMatch.breakdown.brandScore, m: 15 },
                    { k: 'Zone', v: liveMatch.breakdown.locationScore, m: 15 },
                    { k: 'Date', v: liveMatch.breakdown.dateScore, m: 15 },
                    { k: 'Text', v: liveMatch.breakdown.descriptionScore, m: 15 },
                  ].map((item) => (
                    <div
                      key={item.k}
                      className="rounded-lg border border-[#E5E0D5] bg-white p-2 text-center dark:border-[#223656] dark:bg-[#111F35]"
                    >
                      <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        {item.k}
                      </p>
                      <p className="text-xs font-bold text-[#0F1E36] dark:text-emerald-400">
                        {item.v}/{item.m}
                      </p>
                    </div>
                  ))}
                </div>

                <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                  {liveMatch.evidence.slice(0, 3).map((ev) => (
                    <li key={ev} className="flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      {ev}
                    </li>
                  ))}
                </ul>

                <div className="flex items-center justify-between border-t border-[#E5E0D5] pt-3 dark:border-[#223656]">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Similarity ranks candidates; staff verify proof.
                  </span>
                  <Link
                    to={`/items/${activePreviewItem.id}`}
                    className="text-xs font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
                  >
                    Open Live Case &rarr;
                  </Link>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* Architecture & Security Pillars */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-8 max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
            Engineering &amp; Trust
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0F1E36] dark:text-white">
            Designed like production campus infrastructure
          </h2>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          <Card className="p-6">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F1E36] text-emerald-400">
              <FileSearch className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="text-base font-bold text-[#0F1E36] dark:text-white">
              Transparent Match Scoring
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Deterministic scoring across category, color, brand, campus proximity graph, date
              window, and tokenized description overlap—with zero opaque AI black boxes.
            </p>
          </Card>

          <Card className="p-6">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F1E36] text-emerald-400">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="text-base font-bold text-[#0F1E36] dark:text-white">
              Privacy &amp; RLS Enforcement
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Public views omit student IDs, phone numbers, and verification prompts. Private claim
              evidence lives in restricted buckets accessible only to the claimant and campus staff.
            </p>
          </Card>

          <Card className="p-6">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F1E36] text-emerald-400">
              <UserCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="text-base font-bold text-[#0F1E36] dark:text-white">
              Human-Verified Handovers
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              Database uniqueness constraints prevent duplicate winning claims. Staff review proof,
              issue a 6-character pickup code, and confirm desk handover with audit logs.
            </p>
          </Card>
        </div>

        <Card className="mt-8 flex flex-col items-start justify-between gap-4 border-[#0F1E36]/15 bg-[#0F1E36] p-6 text-white sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-emerald-300 text-xs font-semibold uppercase tracking-wider">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              2-Minute Interactive Walkthrough
            </div>
            <h3 className="text-lg font-bold">
              Test the complete student-to-staff recovery workflow right now
            </h3>
            <p className="text-sm text-slate-300">
              Report an item, inspect matches, submit a claim, switch to Demo Staff View, approve,
              and confirm return.
            </p>
          </div>
          <Button size="lg" onClick={() => void handleExploreDemo()} className="shrink-0">
            Launch Demo Workspace
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </Card>
      </section>
    </div>
  );
}
