import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, FileSearch, Send } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { ITEM_CATEGORIES } from '@/config/categories';
import { CAMPUS_LOCATIONS } from '@/config/locations';
import { ImageUploadField } from '@/features/reports/ImageUploadField';
import { PrivateClueBuilder } from '@/features/reports/PrivateClueBuilder';
import { apiRequest } from '@/lib/apiClient';
import type { PrivateClueInput } from '@/schemas/report';

interface CreatedReportResponse {
  report: {
    id: string;
    title: string;
    status: string;
    aiStatus: string;
  };
  jobQueued: boolean;
}

export function ReportLostPage() {
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState<string>(ITEM_CATEGORIES[0]?.id ?? 'phone');
  const [description, setDescription] = useState('');
  const [lastSeenLocal, setLastSeenLocal] = useState('');
  const [locationId, setLocationId] = useState<string>(CAMPUS_LOCATIONS[0]?.id ?? 'library');
  const [locationDetail, setLocationDetail] = useState('');
  const [visibleTraits, setVisibleTraits] = useState('');
  const [imageUploadId, setImageUploadId] = useState<string | null>(null);
  const [privateClues, setPrivateClues] = useState<PrivateClueInput[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedReportResponse | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!lastSeenLocal) {
      setError('Please enter the approximate date and time you last saw the item.');
      return;
    }

    const parsedDate = new Date(lastSeenLocal);
    if (Number.isNaN(parsedDate.getTime())) {
      setError('Invalid last-seen date and time.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await apiRequest<CreatedReportResponse>('/api/reports/lost', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          categoryId,
          description: description.trim(),
          lastSeenAt: parsedDate.toISOString(),
          locationId,
          locationDetail: locationDetail.trim() || undefined,
          visibleTraits: visibleTraits.trim() || undefined,
          imageUploadId,
          privateClues,
        }),
      });

      setCreated(response);
      setTitle('');
      setDescription('');
      setLastSeenLocal('');
      setLocationDetail('');
      setVisibleTraits('');
      setImageUploadId(null);
      setPrivateClues([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit lost item report.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        badge={<Badge tone="indigo">Lost Item Report</Badge>}
        title="Report a Lost Item"
        description="Provide clear public characteristics for proactive matching and optional encrypted private ownership clues to verify rightful ownership later."
      />

      {created && (
        <Card className="border-emerald-500/35 bg-emerald-500/10 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Lost report submitted: {created.report.title}
                </h2>
                <p className="mt-1 text-xs text-emerald-200/90">
                  Saved securely in Supabase. Background AI analysis job queued:{' '}
                  {created.jobQueued ? 'Yes (Stage 4 pipeline)' : 'Pending'}.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to={`/reports/lost/${created.report.id}`}>
                <Button variant="secondary" size="sm">
                  View Report
                </Button>
              </Link>
              <Link to="/my-reports">
                <Button variant="primary" size="sm">
                  My Reports
                </Button>
              </Link>
            </div>
          </div>
        </Card>
      )}

      <Card>
        <CardHeader
          title="Lost Item Details"
          subtitle="All fields are validated on the server before saving"
          action={<FileSearch className="h-5 w-5 text-indigo-400" />}
        />
        <CardBody>
          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 text-xs text-rose-200"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label htmlFor="lost-title" className="block text-xs font-medium text-slate-300">
                  Item Name *
                </label>
                <input
                  id="lost-title"
                  type="text"
                  required
                  minLength={2}
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Dark Blue Nike Backpack"
                  className="mt-1.5 w-full rounded-xl border border-navy-600 bg-navy-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
                />
              </div>

              <div>
                <label htmlFor="lost-category" className="block text-xs font-medium text-slate-300">
                  Category *
                </label>
                <select
                  id="lost-category"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-navy-600 bg-navy-950 px-3.5 py-2.5 text-sm text-white focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
                >
                  {ITEM_CATEGORIES.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="lost-description"
                className="block text-xs font-medium text-slate-300"
              >
                Public Description *
              </label>
              <textarea
                id="lost-description"
                required
                minLength={10}
                maxLength={2000}
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe size, brand, colors, case, or anything publicly helpful for matching..."
                className="mt-1.5 w-full rounded-xl border border-navy-600 bg-navy-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <label htmlFor="lost-date" className="block text-xs font-medium text-slate-300">
                  Last-Seen Date &amp; Time *
                </label>
                <input
                  id="lost-date"
                  type="datetime-local"
                  required
                  value={lastSeenLocal}
                  onChange={(e) => setLastSeenLocal(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-navy-600 bg-navy-950 px-3.5 py-2.5 text-sm text-white focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
                />
              </div>

              <div>
                <label
                  htmlFor="lost-location"
                  className="block text-xs font-medium text-slate-300"
                >
                  Campus Location *
                </label>
                <select
                  id="lost-location"
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-navy-600 bg-navy-950 px-3.5 py-2.5 text-sm text-white focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
                >
                  {CAMPUS_LOCATIONS.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="lost-location-detail"
                  className="block text-xs font-medium text-slate-300"
                >
                  Location Details (optional)
                </label>
                <input
                  id="lost-location-detail"
                  type="text"
                  maxLength={200}
                  value={locationDetail}
                  onChange={(e) => setLocationDetail(e.target.value)}
                  placeholder="e.g. 2nd floor reading table"
                  className="mt-1.5 w-full rounded-xl border border-navy-600 bg-navy-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
                />
              </div>
            </div>

            <div>
              <label htmlFor="lost-traits" className="block text-xs font-medium text-slate-300">
                Distinctive Visible Characteristics (optional)
              </label>
              <input
                id="lost-traits"
                type="text"
                maxLength={500}
                value={visibleTraits}
                onChange={(e) => setVisibleTraits(e.target.value)}
                placeholder="e.g. White embroidered Swoosh logo, silver zipper pull"
                className="mt-1.5 w-full rounded-xl border border-navy-600 bg-navy-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
              />
            </div>

            <ImageUploadField
              reportType="lost"
              uploadId={imageUploadId}
              onUploadChange={setImageUploadId}
            />

            <PrivateClueBuilder
              title="Private Ownership Clues (Optional)"
              subtitle="Never exposed in public listings, Match Radar, or AI prompts. Encrypted/hashed on the server."
              clues={privateClues}
              onChange={setPrivateClues}
            />

            <div className="flex justify-end">
              <Button type="submit" variant="primary" size="lg" disabled={submitting}>
                <Send className="h-4 w-4" />
                {submitting ? 'Submitting Lost Report...' : 'Submit Lost Report'}
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
