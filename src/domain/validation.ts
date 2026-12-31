import { z } from 'zod';
import { ALLOWED_IMAGE_MIME_TYPES, MAX_IMAGE_BYTES } from './constants';
import {
  CampusZoneSchema,
  ItemCategorySchema,
  ItemColorSchema,
  ReportKindSchema,
  type CreateClaimInput,
  type CreateItemInput,
  type ReviewClaimInput,
} from './models';

const UNSAFE_PATTERN = /<\s*script|javascript:|onerror\s*=|onload\s*=/i;

function stripControlChars(value: string): string {
  let out = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if ((code >= 32 && code !== 127) || code === 9 || code === 10 || code === 13) {
      out += value[i];
    }
  }
  return out;
}

export function sanitizeText(value: string): string {
  return stripControlChars(value)
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function safeString(min: number, max: number, label: string) {
  return z
    .string()
    .transform((v) => sanitizeText(v))
    .refine((v) => v.length >= min, `${label} must be at least ${min} characters.`)
    .refine((v) => v.length <= max, `${label} must be at most ${max} characters.`)
    .refine((v) => !UNSAFE_PATTERN.test(v), `${label} contains disallowed markup or script patterns.`);
}

export const CreateItemSchema = z.object({
  kind: ReportKindSchema,
  title: safeString(4, 90, 'Item title'),
  category: ItemCategorySchema,
  color: ItemColorSchema,
  brand: safeString(2, 50, 'Brand or model'),
  description: safeString(12, 800, 'Description'),
  campusZone: CampusZoneSchema,
  areaHint: safeString(3, 80, 'Area hint'),
  eventDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Please choose a valid date (YYYY-MM-DD).')
    .refine((dateStr) => {
      const parsed = new Date(`${dateStr}T00:00:00Z`);
      if (Number.isNaN(parsed.getTime())) return false;
      const tomorrow = new Date();
      tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
      return parsed <= tomorrow;
    }, 'Date cannot be in the future.'),
  verificationPrompt: z
    .string()
    .optional()
    .transform((v) => (v ? sanitizeText(v) : undefined))
    .refine((v) => !v || v.length <= 240, 'Verification question must be 240 characters or fewer.')
    .refine((v) => !v || !UNSAFE_PATTERN.test(v), 'Verification question contains disallowed patterns.'),
});

export const CreateClaimSchema = z.object({
  itemId: z.string().min(1, 'Target item is required.'),
  matchedReportId: z.string().nullable().optional(),
  ownershipStatement: safeString(15, 1000, 'Ownership statement'),
  identifyingDetails: safeString(4, 300, 'Identifying details'),
});

export const ReviewClaimSchema = z
  .object({
    claimId: z.string().min(1, 'Claim ID is required.'),
    decision: z.enum(['under_review', 'approved', 'rejected']),
    staffNotes: z
      .string()
      .optional()
      .transform((v) => (v ? sanitizeText(v) : undefined))
      .refine((v) => !v || v.length <= 500, 'Staff notes must be 500 characters or fewer.'),
    rejectionReason: z
      .string()
      .optional()
      .transform((v) => (v ? sanitizeText(v) : undefined))
      .refine((v) => !v || v.length <= 300, 'Rejection reason must be 300 characters or fewer.'),
  })
  .superRefine((val, ctx) => {
    if (val.decision === 'rejected' && (!val.rejectionReason || val.rejectionReason.length < 8)) {
      ctx.addIssue({
        code: 'custom',
        path: ['rejectionReason'],
        message: 'Please provide a clear rejection reason (at least 8 characters).',
      });
    }
  });

export interface FileValidationResult {
  valid: boolean;
  error?: string;
}

export function validateImageFile(file: File): FileValidationResult {
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    return {
      valid: false,
      error: 'Only JPEG, PNG, or WebP images are permitted.',
    };
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
    return {
      valid: false,
      error: 'Image file extension must be .jpg, .jpeg, .png, or .webp.',
    };
  }
  if (file.size <= 0) {
    return {
      valid: false,
      error: 'Selected image file appears empty.',
    };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return {
      valid: false,
      error: 'Image exceeds the 2 MB upload limit.',
    };
  }
  return { valid: true };
}

export function validateCreateItemInput(input: CreateItemInput): {
  success: true;
  data: z.infer<typeof CreateItemSchema>;
} | {
  success: false;
  fieldErrors: Record<string, string>;
} {
  const result = CreateItemSchema.safeParse(input);
  if (result.success) {
    return { success: true, data: result.data };
  }
  const fieldErrors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? 'form');
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return { success: false, fieldErrors };
}

export function validateCreateClaimInput(input: CreateClaimInput): {
  success: true;
  data: z.infer<typeof CreateClaimSchema>;
} | {
  success: false;
  fieldErrors: Record<string, string>;
} {
  const result = CreateClaimSchema.safeParse(input);
  if (result.success) {
    return { success: true, data: result.data };
  }
  const fieldErrors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? 'form');
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return { success: false, fieldErrors };
}

export function validateReviewClaimInput(input: ReviewClaimInput): {
  success: true;
  data: z.infer<typeof ReviewClaimSchema>;
} | {
  success: false;
  fieldErrors: Record<string, string>;
} {
  const result = ReviewClaimSchema.safeParse(input);
  if (result.success) {
    return { success: true, data: result.data };
  }
  const fieldErrors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? 'form');
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return { success: false, fieldErrors };
}

/**
 * Simple sliding-window client rate-limit guard for interactive submissions.
 * Server/PostgreSQL enforces its own authoritative rate limits in Connected Mode.
 */
const actionTimestamps = new Map<string, number[]>();

export function assertClientRateLimit(
  actionKey: string,
  maxRequests = 8,
  windowMs = 60_000,
): void {
  const now = Date.now();
  const recent = (actionTimestamps.get(actionKey) ?? []).filter((ts) => now - ts < windowMs);
  if (recent.length >= maxRequests) {
    throw new Error('Too many rapid submissions. Please wait a few seconds before trying again.');
  }
  recent.push(now);
  actionTimestamps.set(actionKey, recent);
}

export function resetClientRateLimits(): void {
  actionTimestamps.clear();
}
