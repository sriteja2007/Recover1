import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Lock, Sparkles, Upload } from 'lucide-react';
import { useAuthMode } from '@/app/AuthModeProvider';
import { CAMPUS_ZONES, ITEM_CATEGORIES, ITEM_COLORS } from '@/domain/constants';
import { findMatchesForItem } from '@/domain/matching';
import type { ItemReport, ReportKind } from '@/domain/models';
import { validateCreateItemInput, validateImageFile } from '@/domain/validation';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  NativeSelect,
  PageHeader,
  Textarea,
  cn,
} from '@/components/ui/primitives';
import { MatchBreakdownCard } from '@/components/items/MatchBreakdownCard';

export function ReportItemPage() {
  const { repository, user, refreshNotificationsCount } = useAuthMode();
  const navigate = useNavigate();

  const [kind, setKind] = useState<ReportKind>('lost');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<(typeof ITEM_CATEGORIES)[number]>('Electronics');
  const [color, setColor] = useState<(typeof ITEM_COLORS)[number]>('Black');
  const [brand, setBrand] = useState('');
  const [campusZone, setCampusZone] = useState<(typeof CAMPUS_ZONES)[number]>('Lecture Hall Complex (LHC)');
  const [areaHint, setAreaHint] = useState('');
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [verificationPrompt, setVerificationPrompt] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const [catalogItems, setCatalogItems] = useState<ItemReport[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    void repository
      .listItems({ status: 'active', pageSize: 24 })
      .then((res) => setCatalogItems(res.items))
      .catch(() => {});
  }, [repository]);

  const liveDraftMatches = useMemo(() => {
    if (title.trim().length < 3 && brand.trim().length < 2 && description.trim().length < 6) {
      return [];
    }
    const draft: ItemReport = {
      id: 'draft-preview',
      kind,
      title: title || 'Draft item',
      category,
      color,
      brand: brand || 'Unknown',
      description: description || title,
      campusZone,
      areaHint: areaHint || campusZone,
      eventDate,
      status: 'open',
      reporterId: user?.id ?? 'draft-user',
      reporterDisplayName: user?.displayName ?? 'You',
      imageUrl: null,
      imagePath: null,
      verificationPrompt: null,
      isHiddenByModeration: false,
      moderationReason: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    return findMatchesForItem(draft, catalogItems, { minScore: 38, limit: 3 });
  }, [areaHint, brand, campusZone, catalogItems, category, color, description, eventDate, kind, title, user]);

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setImageFile(null);
      setImagePreview(null);
      return;
    }
    const check = validateImageFile(file);
    if (!check.valid) {
      setFieldErrors((prev) => ({ ...prev, image: check.error ?? 'Invalid image file.' }));
      e.target.value = '';
      return;
    }
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.image;
      return next;
    });
    setImageFile(file);
    const reader = new FileReader();
    reader.onload = () => setImagePreview(String(reader.result));
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitError(null);

    const validation = validateCreateItemInput({
      kind,
      title,
      category,
      color,
      brand,
      description,
      campusZone,
      areaHint,
      eventDate,
      verificationPrompt: verificationPrompt || undefined,
    });
    if (!validation.success) {
      setFieldErrors(validation.fieldErrors);
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      const created = await repository.createItem({
        ...validation.data,
        imageFile,
        imagePreviewDataUrl: imagePreview,
      });
      await refreshNotificationsCount();
      navigate(`/items/${created.id}`, { state: { newlyCreated: true } });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit report.');
    } finally {
      setSubmitting(false);
    }
  }

  if (!user) {
    return (
      <EmptyState
        icon={<Lock className="h-6 w-6" />}
        title="Sign in to file a report"
        description="Connected Mode requires a verified campus account before submitting reports."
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
        eyebrow="New Entry"
        title="Report a Lost or Found Item"
        description="Provide accurate campus zone, color, and brand details so CampusRecover can rank matching candidates automatically."
      />

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="p-5 sm:p-6 lg:col-span-7">
          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            {submitError ? (
              <AlertBanner tone="error" title="Submission failed" message={submitError} />
            ) : null}

            {/* Kind Switch */}
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-[#0F1E36] dark:text-slate-200">
                Report Type
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(['lost', 'found'] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setKind(option)}
                    className={cn(
                      'rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer',
                      kind === option
                        ? 'border-[#059669] bg-emerald-50 text-emerald-900 dark:border-emerald-400 dark:bg-emerald-950/60 dark:text-emerald-200'
                        : 'border-[#D9D2C5] bg-white text-slate-700 hover:bg-[#FAF8F5] dark:border-[#223656] dark:bg-[#0D1A2E] dark:text-slate-300',
                    )}
                  >
                    {option === 'lost' ? 'I Lost Something' : 'I Found Something'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="report-title" className="mb-1.5 block text-xs font-semibold">
                Item Title <span className="text-rose-600">*</span>
              </label>
              <Input
                id="report-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Casio fx-991ES Scientific Calculator"
                aria-invalid={Boolean(fieldErrors.title)}
              />
              {fieldErrors.title ? (
                <p className="mt-1 text-xs text-rose-600">{fieldErrors.title}</p>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="report-category" className="mb-1.5 block text-xs font-semibold">
                  Category
                </label>
                <NativeSelect
                  id="report-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as (typeof ITEM_CATEGORIES)[number])}
                >
                  {ITEM_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </NativeSelect>
              </div>

              <div>
                <label htmlFor="report-color" className="mb-1.5 block text-xs font-semibold">
                  Primary Color
                </label>
                <NativeSelect
                  id="report-color"
                  value={color}
                  onChange={(e) => setColor(e.target.value as (typeof ITEM_COLORS)[number])}
                >
                  {ITEM_COLORS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </NativeSelect>
              </div>

              <div>
                <label htmlFor="report-brand" className="mb-1.5 block text-xs font-semibold">
                  Brand / Model <span className="text-rose-600">*</span>
                </label>
                <Input
                  id="report-brand"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="e.g., Casio, Sony, Wildcraft"
                  aria-invalid={Boolean(fieldErrors.brand)}
                />
                {fieldErrors.brand ? (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.brand}</p>
                ) : null}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="report-zone" className="mb-1.5 block text-xs font-semibold">
                  Campus Zone
                </label>
                <NativeSelect
                  id="report-zone"
                  value={campusZone}
                  onChange={(e) => setCampusZone(e.target.value as (typeof CAMPUS_ZONES)[number])}
                >
                  {CAMPUS_ZONES.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </NativeSelect>
              </div>

              <div>
                <label htmlFor="report-area-hint" className="mb-1.5 block text-xs font-semibold">
                  General Area Hint <span className="text-rose-600">*</span>
                </label>
                <Input
                  id="report-area-hint"
                  value={areaHint}
                  onChange={(e) => setAreaHint(e.target.value)}
                  placeholder="e.g., Room LHC-204"
                  aria-invalid={Boolean(fieldErrors.areaHint)}
                />
                {fieldErrors.areaHint ? (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.areaHint}</p>
                ) : null}
              </div>

              <div>
                <label htmlFor="report-date" className="mb-1.5 block text-xs font-semibold">
                  Date {kind === 'lost' ? 'Lost' : 'Found'} <span className="text-rose-600">*</span>
                </label>
                <Input
                  id="report-date"
                  type="date"
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.eventDate)}
                />
                {fieldErrors.eventDate ? (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.eventDate}</p>
                ) : null}
              </div>
            </div>

            <div>
              <label htmlFor="report-description" className="mb-1.5 block text-xs font-semibold">
                Public Description <span className="text-rose-600">*</span>
              </label>
              <Textarea
                id="report-description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe visible features, protective sleeve, or where it was seen. Do NOT include phone numbers, student IDs, or private PINs."
                aria-invalid={Boolean(fieldErrors.description)}
              />
              {fieldErrors.description ? (
                <p className="mt-1 text-xs text-rose-600">{fieldErrors.description}</p>
              ) : null}
            </div>

            <div>
              <label htmlFor="report-secret-prompt" className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold">
                <Lock className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                Private Verification Detail (Hidden from Public Browse)
              </label>
              <Input
                id="report-secret-prompt"
                value={verificationPrompt}
                onChange={(e) => setVerificationPrompt(e.target.value)}
                placeholder="Optional: unique sticker, engraved initials, or lockscreen detail only staff & you see"
                aria-invalid={Boolean(fieldErrors.verificationPrompt)}
              />
              {fieldErrors.verificationPrompt ? (
                <p className="mt-1 text-xs text-rose-600">{fieldErrors.verificationPrompt}</p>
              ) : null}
            </div>

            <div>
              <label htmlFor="report-image" className="mb-1.5 block text-xs font-semibold">
                Item Photo (Optional — JPEG, PNG, WebP up to 2 MB)
              </label>
              <label
                htmlFor="report-image"
                className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#D9D2C5] bg-[#FAF8F5] px-4 py-4 text-xs font-medium text-slate-700 hover:border-emerald-600 dark:border-[#2A4166] dark:bg-[#0D1A2E] dark:text-slate-300"
              >
                <Upload className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <span>{imageFile ? `${imageFile.name} (${Math.round(imageFile.size / 1024)} KB)` : 'Choose image file for preview'}</span>
              </label>
              <input
                id="report-image"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="sr-only"
              />
              {fieldErrors.image ? (
                <p className="mt-1 text-xs text-rose-600">{fieldErrors.image}</p>
              ) : null}
              {imagePreview ? (
                <div className="mt-3 overflow-hidden rounded-xl border border-[#E5E0D5] bg-white p-2 dark:border-[#223656]">
                  <img
                    src={imagePreview}
                    alt="Selected item preview"
                    className="h-40 w-full rounded-lg object-contain"
                  />
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <Link to="/browse">
                <Button variant="outline">Cancel</Button>
              </Link>
              <Button type="submit" disabled={submitting}>
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {submitting ? 'Publishing Report...' : 'Publish Report & Run Matching'}
              </Button>
            </div>
          </form>
        </Card>

        {/* Live Match Preview Sidebar */}
        <div className="min-w-0 space-y-4 lg:col-span-5">
          <Card className="p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-[#0F1E36] dark:text-white">
                <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                Live Match Preview
              </h2>
              <Badge tone="emerald">{liveDraftMatches.length} found</Badge>
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              As you enter item details, CampusRecover checks active{' '}
              {kind === 'lost' ? 'found' : 'lost'} reports in real time.
            </p>

            <div className="mt-4 space-y-3">
              {liveDraftMatches.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#D9D2C5] p-5 text-center text-xs text-slate-500 dark:border-[#223656] dark:text-slate-400">
                  Start typing a title, brand (e.g. &ldquo;Casio&rdquo; or &ldquo;Sony&rdquo;), or
                  select a campus zone to preview ranked matches.
                </div>
              ) : (
                liveDraftMatches.map((m) => (
                  <MatchBreakdownCard key={m.targetItem.id} match={m} showClaimButton={false} />
                ))
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
