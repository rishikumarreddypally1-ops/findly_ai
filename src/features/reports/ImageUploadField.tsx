import { useEffect, useState, type ChangeEvent } from 'react';
import { AlertCircle, CheckCircle2, ImagePlus, Trash2, UploadCloud } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { apiRequest } from '@/lib/apiClient';
import { validateClientImageFile } from '@/lib/imageValidation';
import { getSupabaseClient } from '@/lib/supabaseClient';

interface UploadReservationResponse {
  uploadId: string;
  path: string;
  token: string;
  expiresAt: string;
}

interface ImageUploadFieldProps {
  reportType: 'lost' | 'found';
  uploadId: string | null;
  onUploadChange: (uploadId: string | null) => void;
}

export function ImageUploadField({
  reportType,
  uploadId,
  onUploadChange,
}: ImageUploadFieldProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  function clearImage() {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewUrl(null);
    setFileName(null);
    setError(null);
    onUploadChange(null);
  }

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError(null);
    const check = validateClientImageFile(file);
    if (!check.valid || !check.extension || !check.mimeType) {
      setError(check.error ?? 'Invalid image file.');
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      setError('Supabase is not configured in .env.local.');
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(objectUrl);
    setFileName(file.name);
    setUploading(true);
    onUploadChange(null);

    try {
      const reservation = await apiRequest<UploadReservationResponse>('/api/images/upload-url', {
        method: 'POST',
        body: JSON.stringify({
          reportType,
          fileExt: check.extension,
          declaredMimeType: check.mimeType,
          fileSizeBytes: file.size,
        }),
      });

      const { error: uploadError } = await supabase.storage
        .from('item-images')
        .uploadToSignedUrl(reservation.path, reservation.token, file, {
          contentType: check.mimeType,
          upsert: false,
        });

      if (uploadError) {
        throw new Error(uploadError.message);
      }

      onUploadChange(reservation.uploadId);
    } catch (err) {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      setFileName(null);
      onUploadChange(null);
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="block text-xs font-medium text-slate-300">
          Item Photograph (JPEG, PNG, WebP — max 5 MB)
        </label>
        {uploadId && (
          <Badge tone="emerald">
            <CheckCircle2 className="h-3 w-3" />
            Uploaded to private storage
          </Badge>
        )}
      </div>

      {previewUrl ? (
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-xl border border-navy-700 bg-navy-950/70 p-3.5">
          <img
            src={previewUrl}
            alt="Selected item preview"
            className="h-24 w-24 rounded-lg object-cover border border-navy-700 shrink-0"
          />
          <div className="flex-1 min-w-0">
            <p className="truncate text-sm font-medium text-white">{fileName}</p>
            <p className="mt-1 text-xs text-slate-400">
              {uploading
                ? 'Uploading securely to private storage...'
                : uploadId
                  ? 'Ready — server will verify file signature on submit.'
                  : 'Upload pending.'}
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={clearImage}
            disabled={uploading}
            aria-label="Remove uploaded image"
          >
            <Trash2 className="h-4 w-4 text-rose-400" />
            Remove
          </Button>
        </div>
      ) : (
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-navy-600 bg-navy-950/50 px-4 py-6 text-center transition-colors hover:border-indigo-400/60 hover:bg-navy-900/60">
          <div className="rounded-xl bg-indigo-500/15 p-2.5 text-indigo-400 border border-indigo-500/30">
            {uploading ? (
              <UploadCloud className="h-5 w-5 animate-pulse" />
            ) : (
              <ImagePlus className="h-5 w-5" />
            )}
          </div>
          <span className="mt-2.5 text-sm font-medium text-slate-200">
            Click to choose an item photo
          </span>
          <span className="mt-1 text-xs text-slate-400">
            Stored privately — visible only via short-lived authorized links
          </span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileSelect}
            disabled={uploading}
            className="sr-only"
          />
        </label>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
