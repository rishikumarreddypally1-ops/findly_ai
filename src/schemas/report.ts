import { z } from 'zod';
import { ITEM_CATEGORIES } from '../config/categories.js';
import { CAMPUS_LOCATIONS } from '../config/locations.js';

const CATEGORY_IDS = ITEM_CATEGORIES.map((c) => c.id) as [string, ...string[]];
const LOCATION_IDS = CAMPUS_LOCATIONS.map((l) => l.id) as [string, ...string[]];

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const ALLOWED_IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const;

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MiB

export const privateClueInputSchema = z
  .object({
    mode: z.enum(['exact_secret', 'descriptive_detail']),
    prompt: z
      .string()
      .trim()
      .min(5, 'Verification prompt must be at least 5 characters')
      .max(180, 'Verification prompt cannot exceed 180 characters'),
    answer: z
      .string()
      .trim()
      .min(1, 'Verification answer is required')
      .max(160, 'Verification answer cannot exceed 160 characters'),
  })
  .strict();

const baseReportSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'Item name must be at least 2 characters')
    .max(140, 'Item name cannot exceed 140 characters'),
  categoryId: z.enum(CATEGORY_IDS, {
    message: 'Please select a valid item category',
  }),
  description: z
    .string()
    .trim()
    .min(10, 'Please provide at least 10 characters describing the item')
    .max(2000, 'Description cannot exceed 2000 characters'),
  visibleTraits: z
    .string()
    .trim()
    .max(500, 'Visible traits cannot exceed 500 characters')
    .optional()
    .transform((val) => (val && val.length > 0 ? val : null)),
  locationId: z.enum(LOCATION_IDS, {
    message: 'Please select a valid campus location',
  }),
  locationDetail: z
    .string()
    .trim()
    .max(200, 'Location details cannot exceed 200 characters')
    .optional()
    .transform((val) => (val && val.length > 0 ? val : null)),
  imageUploadId: z
    .string()
    .uuid('Invalid image upload reference')
    .optional()
    .nullable()
    .transform((val) => val ?? null),
  privateClues: z
    .array(privateClueInputSchema)
    .max(5, 'You can add up to 5 private verification clues')
    .optional()
    .default([]),
});

export const createLostReportSchema = baseReportSchema
  .extend({
    lastSeenAt: z.string().datetime({ offset: true, message: 'Valid last-seen date & time is required' }),
  })
  .strict();

export const createFoundReportSchema = baseReportSchema
  .extend({
    foundAt: z.string().datetime({ offset: true, message: 'Valid found date & time is required' }),
    itemCondition: z
      .string()
      .trim()
      .min(2, 'Condition must be at least 2 characters')
      .max(120, 'Condition cannot exceed 120 characters')
      .optional()
      .nullable()
      .transform((val) => (val && val.length > 0 ? val : null)),
  })
  .strict();

export const uploadUrlRequestSchema = z
  .object({
    reportType: z.enum(['lost', 'found']),
    fileExt: z.enum(ALLOWED_IMAGE_EXTENSIONS),
    declaredMimeType: z.enum(ALLOWED_IMAGE_MIME_TYPES),
    fileSizeBytes: z
      .number()
      .int()
      .min(1, 'Image file cannot be empty')
      .max(MAX_IMAGE_BYTES, 'Image file must be 5 MB or smaller'),
  })
  .strict();

export const signedImageUrlRequestSchema = z
  .object({
    reportType: z.enum(['lost', 'found']),
    reportId: z.string().uuid('Invalid report id'),
  })
  .strict();

export type PrivateClueInput = z.infer<typeof privateClueInputSchema>;
export type CreateLostReportInput = z.infer<typeof createLostReportSchema>;
export type CreateFoundReportInput = z.infer<typeof createFoundReportSchema>;
export type UploadUrlRequestInput = z.infer<typeof uploadUrlRequestSchema>;
export type SignedImageUrlRequestInput = z.infer<typeof signedImageUrlRequestSchema>;
