import { z } from 'zod';

export const updateProfileSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(100, 'Full name cannot exceed 100 characters'),
    campusId: z
      .string()
      .trim()
      .max(40, 'Campus ID cannot exceed 40 characters')
      .optional()
      .transform((val) => (val && val.length > 0 ? val : null)),
    avatarUrl: z
      .string()
      .trim()
      .url('Avatar URL must be a valid URL')
      .max(500, 'Avatar URL is too long')
      .optional()
      .nullable()
      .transform((val) => (val && val.length > 0 ? val : null)),
  })
  .strict();

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
