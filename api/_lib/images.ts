import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { MAX_IMAGE_BYTES } from '../../src/schemas/report.js';

export type DetectedImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

export class ImageValidationError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status = 400, code = 'INVALID_IMAGE') {
    super(message);
    this.name = 'ImageValidationError';
    this.status = status;
    this.code = code;
  }
}

/**
 * Inspects file magic bytes (header signature) rather than trusting file extension or MIME.
 */
export function inspectImageMagicBytes(bytes: Uint8Array): DetectedImageMime | null {
  if (bytes.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: "RIFF" (0..3) + "WEBP" (8..11)
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'image/webp';
  }

  return null;
}

export interface ValidatedUploadResult {
  uploadId: string;
  detectedMimeType: DetectedImageMime;
  sha256Checksum: string;
}

interface ImageUploadRow {
  id: string;
  user_id: string;
  bucket_id: string;
  storage_path: string;
  report_type: string;
  lost_report_id: string | null;
  found_report_id: string | null;
  status: string;
  expires_at: string;
}

export async function verifyAndPrepareUploadedImage(
  admin: SupabaseClient,
  params: {
    uploadId: string;
    callerUserId: string;
    reportType: 'lost' | 'found';
  },
): Promise<ValidatedUploadResult> {
  const { data: upload, error: lookupError } = await admin
    .from('image_uploads')
    .select(
      'id, user_id, bucket_id, storage_path, report_type, lost_report_id, found_report_id, status, expires_at',
    )
    .eq('id', params.uploadId)
    .maybeSingle<ImageUploadRow>();

  if (lookupError || !upload) {
    throw new ImageValidationError('Image upload record was not found.', 404, 'UPLOAD_NOT_FOUND');
  }

  if (upload.user_id !== params.callerUserId) {
    throw new ImageValidationError(
      'You are not authorized to attach this image.',
      403,
      'UPLOAD_FORBIDDEN',
    );
  }

  if (
    upload.report_type !== params.reportType ||
    upload.status !== 'pending_validation' ||
    upload.lost_report_id !== null ||
    upload.found_report_id !== null
  ) {
    throw new ImageValidationError(
      'Image upload reservation is invalid or already used.',
      409,
      'UPLOAD_INVALID_STATE',
    );
  }

  if (new Date(upload.expires_at).getTime() <= Date.now()) {
    await admin.storage.from(upload.bucket_id).remove([upload.storage_path]);
    await admin
      .from('image_uploads')
      .update({ status: 'expired_cleaned' })
      .eq('id', upload.id);
    throw new ImageValidationError(
      'Upload session expired. Please upload the image again.',
      410,
      'UPLOAD_EXPIRED',
    );
  }

  const { data: fileBlob, error: downloadError } = await admin.storage
    .from(upload.bucket_id)
    .download(upload.storage_path);

  if (downloadError || !fileBlob) {
    throw new ImageValidationError(
      'Uploaded image file could not be retrieved from storage.',
      400,
      'UPLOAD_MISSING_OBJECT',
    );
  }

  const arrayBuffer = await fileBlob.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);

  if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) {
    await admin.storage.from(upload.bucket_id).remove([upload.storage_path]);
    await admin.from('image_uploads').update({ status: 'rejected' }).eq('id', upload.id);
    throw new ImageValidationError(
      'Uploaded file size is invalid or exceeds the 5 MB limit.',
      400,
      'INVALID_IMAGE_SIZE',
    );
  }

  const detectedMimeType = inspectImageMagicBytes(bytes);
  if (!detectedMimeType) {
    await admin.storage.from(upload.bucket_id).remove([upload.storage_path]);
    await admin.from('image_uploads').update({ status: 'rejected' }).eq('id', upload.id);
    throw new ImageValidationError(
      'File signature is not a valid JPEG, PNG, or WebP image.',
      400,
      'INVALID_IMAGE_SIGNATURE',
    );
  }

  const sha256Checksum = crypto.createHash('sha256').update(bytes).digest('hex');

  return {
    uploadId: upload.id,
    detectedMimeType,
    sha256Checksum,
  };
}

export async function createSignedReadUrlForImageId(
  admin: SupabaseClient,
  imageUploadId: string | null,
  expiresInSeconds = 120,
): Promise<string | null> {
  if (!imageUploadId) {
    return null;
  }

  const { data: upload, error } = await admin
    .from('image_uploads')
    .select('bucket_id, storage_path, status')
    .eq('id', imageUploadId)
    .maybeSingle<{ bucket_id: string; storage_path: string; status: string }>();

  if (error || !upload || upload.status !== 'validated') {
    return null;
  }

  const { data: signed, error: signError } = await admin.storage
    .from(upload.bucket_id)
    .createSignedUrl(upload.storage_path, expiresInSeconds);

  if (signError || !signed?.signedUrl) {
    return null;
  }

  return signed.signedUrl;
}
