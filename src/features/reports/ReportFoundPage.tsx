import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, PackagePlus, Send } from 'lucide-react';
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

export function ReportFoundPage() {
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState<string>(ITEM_CATEGORIES[0]?.id ?? 'phone');
  const [description, setDescription] = useState('');
  const [foundLocal, setFoundLocal] = useState('');
  const [locationId, setLocationId] = useState<string>(CAMPUS_LOCATIONS[0]?.id ?? 'library');
  const [locationDetail, setLocationDetail] = useState('');
  const [itemCondition, setItemCondition] = useState('');
  const [visibleTraits, setVisibleTraits] = useState('');
  const [imageUploadId, setImageUploadId] = useState<string | null>(null);
  const [privateClues, setPrivateClues] = useState<PrivateClueInput[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedReportResponse | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!foundLocal) {
      setError('Please enter the date and time you found the item.');
      return;
    }

    const parsedDate = new Date(foundLocal);
    if (Number.isNaN(parsedDate.getTime())) {
      setError('Invalid found date and time.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await apiRequest<CreatedReportResponse>('/api/reports/found', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          categoryId,
          description: description.trim(),
          foundAt: parsedDate.toISOString(),
          locationId,
          locationDetail: locationDetail.trim() || undefined,
          itemCondition: itemCondition.trim() || undefined,
          visibleTraits: visibleTraits.trim() || undefined,
          imageUploadId,
          privateClues,
        }),
      });

      setCreated(response);
      setTitle('');
      setDescription('');
      setFoundLocal('');
      setLocationDetail('');
      setItemCondition('');
      setVisibleTraits('');
      setImageUploadId(null);
      setPrivateClues([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit found item report.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        badge={<Badge tone="blue">Found Item Report</Badge>}
        title="Report a Found Item"
        description="Upload a photo and visible traits to help Findly AI locate the rightful owner, and optionally withhold a private detail for ownership verification."
      />

      {created && (
        <Card className="border-emerald-500/35 bg-emerald-500/10 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Found report submitted: {created.report.title}
                </h2>
                <p className="mt-1 text-xs text-emerald-200/90">
                  Saved securely in Supabase. Background AI analysis job queued:{' '}
                  {created.jobQueued ? 'Yes (Stage 4 pipeline)' : 'Pending'}.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link to={`/reports/found/${created.report.id}`}>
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
          title="Found Item Details"
          subtitle="Keep sensitive serial numbers or hidden contents in the private observation section below"
          action={<PackagePlus className="h-5 w-5 text-electric-400" />}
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
                <label htmlFor="found-title" className="block text-xs font-medium text-slate-300">
                  Item Name or Estimated Identity *
                </label>
                <input
                  id="found-title"
                  type="text"
                  required
                  minLength={2}
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Blue Sports Backpack"
                  className="mt-1.5 w-full rounded-xl border border-navy-600 bg-navy-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
                />
              </div>

              <div>
                <label
                  htmlFor="found-category"
                  className="block text-xs font-medium text-slate-300"
                >
                  Category *
                </label>
                <select
                  id="found-category"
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
                htmlFor="found-description"
                className="block text-xs font-medium text-slate-300"
              >
                Public Description *
              </label>
              <textarea
                id="found-description"
                required
                minLength={10}
                maxLength={2000}
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe visible colors, general appearance, and where it was left..."
                className="mt-1.5 w-full rounded-xl border border-navy-600 bg-navy-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <label htmlFor="found-date" className="block text-xs font-medium text-slate-300">
                  Found Date &amp; Time *
                </label>
                <input
                  id="found-date"
                  type="datetime-local"
                  required
                  value={foundLocal}
                  onChange={(e) => setFoundLocal(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-navy-600 bg-navy-950 px-3.5 py-2.5 text-sm text-white focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
                />
              </div>

              <div>
                <label
                  htmlFor="found-location"
                  className="block text-xs font-medium text-slate-300"
                >
                  Campus Location *
                </label>
                <select
                  id="found-location"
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
                  htmlFor="found-condition"
                  className="block text-xs font-medium text-slate-300"
                >
                  Item Condition (optional)
                </label>
                <input
                  id="found-condition"
                  type="text"
                  maxLength={120}
                  value={itemCondition}
                  onChange={(e) => setItemCondition(e.target.value)}
                  placeholder="e.g. Good, minor scuff on corner"
                  className="mt-1.5 w-full rounded-xl border border-navy-600 bg-navy-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label
                  htmlFor="found-location-detail"
                  className="block text-xs font-medium text-slate-300"
                >
                  Location Details (optional)
                </label>
                <input
                  id="found-location-detail"
                  type="text"
                  maxLength={200}
                  value={locationDetail}
                  onChange={(e) => setLocationDetail(e.target.value)}
                  placeholder="e.g. Near cafeteria vending machines"
                  className="mt-1.5 w-full rounded-xl border border-navy-600 bg-navy-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
                />
              </div>

              <div>
                <label htmlFor="found-traits" className="block text-xs font-medium text-slate-300">
                  Visible Characteristics (optional)
                </label>
                <input
                  id="found-traits"
                  type="text"
                  maxLength={500}
                  value={visibleTraits}
                  onChange={(e) => setVisibleTraits(e.target.value)}
                  placeholder="e.g. White logo on front, side mesh pocket"
                  className="mt-1.5 w-full rounded-xl border border-navy-600 bg-navy-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-400"
                />
              </div>
            </div>

            <ImageUploadField
              reportType="found"
              uploadId={imageUploadId}
              onUploadChange={setImageUploadId}
            />

            <PrivateClueBuilder
              title="Private Finder Observations (Optional)"
              subtitle="Withhold a non-public detail (like initials inside or an object in a pocket) so claimants must prove ownership."
              clues={privateClues}
              onChange={setPrivateClues}
            />

            <div className="flex justify-end">
              <Button type="submit" variant="primary" size="lg" disabled={submitting}>
                <Send className="h-4 w-4" />
                {submitting ? 'Submitting Found Report...' : 'Submit Found Report'}
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
