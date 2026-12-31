import { useState, type ChangeEvent, type FormEvent } from 'react';
import { ShieldAlert, Upload } from 'lucide-react';
import type { ItemReport } from '@/domain/models';
import { validateCreateClaimInput, validateImageFile } from '@/domain/validation';
import {
  AlertBanner,
  Button,
  Input,
  ModalDialog,
  NativeSelect,
  Textarea,
} from '@/components/ui/primitives';

export function ClaimSubmissionModal({
  open,
  onOpenChange,
  item,
  myOppositeItems,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: ItemReport;
  myOppositeItems: ItemReport[];
  onSubmit: (payload: {
    itemId: string;
    matchedReportId: string | null;
    ownershipStatement: string;
    identifyingDetails: string;
    evidenceFile: File | null;
    evidencePreviewDataUrl: string | null;
  }) => Promise<void>;
}) {
  const [ownershipStatement, setOwnershipStatement] = useState('');
  const [identifyingDetails, setIdentifyingDetails] = useState('');
  const [matchedReportId, setMatchedReportId] = useState<string>(myOppositeItems[0]?.id ?? '');
  const [evidenceFile, setEvidenceFile] = useState<File | null>(null);
  const [evidencePreview, setEvidencePreview] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setEvidenceFile(null);
      setEvidencePreview(null);
      return;
    }
    const check = validateImageFile(file);
    if (!check.valid) {
      setFieldErrors((prev) => ({ ...prev, evidence: check.error ?? 'Invalid file.' }));
      e.target.value = '';
      return;
    }
    setFieldErrors((prev) => {
      const copy = { ...prev };
      delete copy.evidence;
      return copy;
    });
    setEvidenceFile(file);
    const reader = new FileReader();
    reader.onload = () => setEvidencePreview(String(reader.result));
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitError(null);

    const validation = validateCreateClaimInput({
      itemId: item.id,
      matchedReportId: matchedReportId || null,
      ownershipStatement,
      identifyingDetails,
    });
    if (!validation.success) {
      setFieldErrors(validation.fieldErrors);
      return;
    }
    setFieldErrors({});
    setSubmitting(true);
    try {
      await onSubmit({
        itemId: item.id,
        matchedReportId: matchedReportId || null,
        ownershipStatement: validation.data.ownershipStatement,
        identifyingDetails: validation.data.identifyingDetails,
        evidenceFile,
        evidencePreviewDataUrl: evidencePreview,
      });
      setOwnershipStatement('');
      setIdentifyingDetails('');
      setEvidenceFile(null);
      setEvidencePreview(null);
      onOpenChange(false);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to submit claim.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Submit Ownership Claim`}
      description={`Provide private verification details for "${item.title}". Only you and authorized campus staff can view your proof.`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Proof evidence is stored privately and never shown publicly. Staff review is mandatory before handover.
          </span>
        </div>

        {submitError ? <AlertBanner tone="error" title="Could not submit claim" message={submitError} /> : null}

        {myOppositeItems.length > 0 ? (
          <div>
            <label htmlFor="claim-linked-report" className="mb-1.5 block text-xs font-semibold">
              Link Your Corresponding Report (Optional)
            </label>
            <NativeSelect
              id="claim-linked-report"
              value={matchedReportId}
              onChange={(e) => setMatchedReportId(e.target.value)}
            >
              <option value="">None — claim directly</option>
              {myOppositeItems.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title} ({m.campusZone})
                </option>
              ))}
            </NativeSelect>
          </div>
        ) : null}

        <div>
          <label htmlFor="claim-ownership-statement" className="mb-1.5 block text-xs font-semibold">
            Ownership Explanation <span className="text-rose-600">*</span>
          </label>
          <Textarea
            id="claim-ownership-statement"
            rows={3}
            value={ownershipStatement}
            onChange={(e) => setOwnershipStatement(e.target.value)}
            placeholder="Describe where and when you lost/owned this item, contents inside, or purchase context (at least 15 characters)..."
            aria-invalid={Boolean(fieldErrors.ownershipStatement)}
          />
          {fieldErrors.ownershipStatement ? (
            <p className="mt-1 text-xs text-rose-600">{fieldErrors.ownershipStatement}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="claim-identifying-details" className="mb-1.5 block text-xs font-semibold">
            Private Identifying Details <span className="text-rose-600">*</span>
          </label>
          <Input
            id="claim-identifying-details"
            value={identifyingDetails}
            onChange={(e) => setIdentifyingDetails(e.target.value)}
            placeholder="e.g., sticker inside pouch, lockscreen wallpaper, last 4 serial digits"
            aria-invalid={Boolean(fieldErrors.identifyingDetails)}
          />
          {fieldErrors.identifyingDetails ? (
            <p className="mt-1 text-xs text-rose-600">{fieldErrors.identifyingDetails}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="claim-evidence-file" className="mb-1.5 block text-xs font-semibold">
            Private Proof Image (Optional — JPEG/PNG/WebP, max 2 MB)
          </label>
          <label
            htmlFor="claim-evidence-file"
            className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#D9D2C5] bg-[#FAF8F5] px-4 py-3 text-xs font-medium text-slate-700 hover:border-emerald-600 dark:border-[#2A4166] dark:bg-[#0D1A2E] dark:text-slate-300"
          >
            <Upload className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            <span>{evidenceFile ? evidenceFile.name : 'Upload invoice, photo, or serial receipt'}</span>
          </label>
          <input
            id="claim-evidence-file"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="sr-only"
          />
          {fieldErrors.evidence ? <p className="mt-1 text-xs text-rose-600">{fieldErrors.evidence}</p> : null}
          {evidencePreview ? (
            <img
              src={evidencePreview}
              alt="Private claim evidence preview"
              className="mt-2 h-28 w-full rounded-xl border border-[#E5E0D5] object-contain bg-white dark:border-[#223656]"
            />
          ) : null}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Submitting Claim...' : 'Submit Claim for Staff Review'}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
