import { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, Lock, MapPin, Tag } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { ITEM_CATEGORIES } from '@/config/categories';
import { CAMPUS_LOCATIONS } from '@/config/locations';
import { apiRequest } from '@/lib/apiClient';

interface ReportDetail {
  id: string;
  reportType: 'lost' | 'found';
  title: string;
  categoryId: string;
  description: string;
  visibleTraits: string | null;
  itemCondition: string | null;
  locationId: string;
  locationDetail: string | null;
  occurredAt: string;
  hasImage: boolean;
  imageUrl: string | null;
  status: string;
  aiStatus: string;
  isOwner: boolean;
  hasPrivateClues?: boolean;
  clueCount?: number;
  createdAt: string;
}

export function ReportDetailPage() {
  const { type, id } = useParams<{ type: string; id: string }>();
  const [report, setReport] = useState<ReportDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!type || !id) {
      setError('Invalid report URL.');
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);

    apiRequest<{ report: ReportDetail }>(`/api/reports/${type}/${id}`)
      .then((res) => {
        if (active) setReport(res.report);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load report.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [type, id]);

  if (loading) {
    return <Card className="p-8 text-center text-sm text-slate-400">Loading report...</Card>;
  }

  if (error || !report) {
    return (
      <Card className="p-8 space-y-4">
        <div className="flex items-start gap-2 text-sm text-rose-200">
          <AlertCircle className="h-5 w-5 text-rose-400 shrink-0" />
          <span>{error ?? 'Report not found.'}</span>
        </div>
        <Link to="/my-reports">
          <Button variant="secondary" size="sm">
            <ArrowLeft className="h-4 w-4" />
            Back to My Reports
          </Button>
        </Link>
      </Card>
    );
  }

  const categoryName =
    ITEM_CATEGORIES.find((c) => c.id === report.categoryId)?.name ?? report.categoryId;
  const locationName =
    CAMPUS_LOCATIONS.find((l) => l.id === report.locationId)?.name ?? report.locationId;

  return (
    <div className="space-y-6">
      <PageHeader
        badge={
          <div className="flex flex-wrap gap-2">
            <Badge tone={report.reportType === 'lost' ? 'indigo' : 'blue'}>
              {report.reportType === 'lost' ? 'Lost Item' : 'Found Item'}
            </Badge>
            <Badge tone="neutral">{report.status}</Badge>
            <Badge tone="amber">AI: {report.aiStatus}</Badge>
          </div>
        }
        title={report.title}
        description={`Submitted on ${new Date(report.createdAt).toLocaleString()}`}
        actions={
          <Link to="/my-reports">
            <Button variant="secondary" size="sm">
              <ArrowLeft className="h-4 w-4" />
              My Reports
            </Button>
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Public Report Details" />
          <CardBody className="space-y-4 text-sm text-slate-300">
            <p className="leading-relaxed text-slate-200">{report.description}</p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 pt-2">
              <div className="rounded-xl border border-navy-800 bg-navy-950/70 p-3.5">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Tag className="h-3.5 w-3.5 text-indigo-400" />
                  <span>Category</span>
                </div>
                <p className="mt-1 font-medium text-white">{categoryName}</p>
              </div>

              <div className="rounded-xl border border-navy-800 bg-navy-950/70 p-3.5">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <MapPin className="h-3.5 w-3.5 text-electric-400" />
                  <span>Campus Location</span>
                </div>
                <p className="mt-1 font-medium text-white">
                  {locationName}
                  {report.locationDetail ? ` — ${report.locationDetail}` : ''}
                </p>
              </div>
            </div>

            {report.visibleTraits && (
              <div className="rounded-xl border border-navy-800 bg-navy-950/70 p-3.5">
                <span className="text-xs text-slate-400">Visible Characteristics</span>
                <p className="mt-1 text-slate-200">{report.visibleTraits}</p>
              </div>
            )}

            {report.itemCondition && (
              <div className="rounded-xl border border-navy-800 bg-navy-950/70 p-3.5">
                <span className="text-xs text-slate-400">Condition</span>
                <p className="mt-1 text-slate-200">{report.itemCondition}</p>
              </div>
            )}

            {report.isOwner && (
              <div className="flex items-center gap-2.5 rounded-xl border border-indigo-500/25 bg-indigo-500/10 p-3.5 text-xs text-indigo-200">
                <Lock className="h-4 w-4 text-indigo-400 shrink-0" />
                <span>
                  {report.hasPrivateClues
                    ? `${report.clueCount} private verification clue${report.clueCount === 1 ? '' : 's'} encrypted/hashed on the server (never shown in API responses).`
                    : 'No private verification clues were attached to this report.'}
                </span>
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Item Photograph" subtitle="Authorized short-lived signed URL" />
          <CardBody>
            {report.imageUrl ? (
              <img
                src={report.imageUrl}
                alt={report.title}
                className="w-full rounded-xl border border-navy-700 object-cover max-h-80"
              />
            ) : (
              <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-navy-700 bg-navy-950/50 text-xs text-slate-400">
                No photograph attached
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
