import {
  ALLOWED_IMAGE_EXTENSIONS,
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_BYTES,
} from '@/schemas/report';

export interface ClientImageValidationResult {
  valid: boolean;
  error?: string;
  extension?: (typeof ALLOWED_IMAGE_EXTENSIONS)[number];
  mimeType?: (typeof ALLOWED_IMAGE_MIME_TYPES)[number];
}

export function validateClientImageFile(file: File): ClientImageValidationResult {
  if (file.size <= 0) {
    return { valid: false, error: 'Selected image file is empty.' };
  }

  if (file.size > MAX_IMAGE_BYTES) {
    return {
      valid: false,
      error: 'Image must be 5 MB or smaller.',
    };
  }

  if (
    !ALLOWED_IMAGE_MIME_TYPES.includes(
      file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number],
    )
  ) {
    return {
      valid: false,
      error: 'Only JPEG, PNG, and WebP images are supported.',
    };
  }

  const rawExt = file.name.split('.').pop()?.toLowerCase() ?? '';
  const extension = ALLOWED_IMAGE_EXTENSIONS.includes(
    rawExt as (typeof ALLOWED_IMAGE_EXTENSIONS)[number],
  )
    ? (rawExt as (typeof ALLOWED_IMAGE_EXTENSIONS)[number])
    : file.type === 'image/png'
      ? 'png'
      : file.type === 'image/webp'
        ? 'webp'
        : 'jpg';

  return {
    valid: true,
    extension,
    mimeType: file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number],
  };
}
