import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  FileSearch,
  Lock,
  PackagePlus,
  RefreshCw,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ITEM_CATEGORIES } from '@/config/categories';
import { CAMPUS_LOCATIONS } from '@/config/locations';
import { apiRequest } from '@/lib/apiClient';

interface MyReportItem {
  id: string;
  reportType: 'lost' | 'found';
  title: string;
  categoryId: string;
  description: string;
  locationId: string;
  occurredAt: string;
  hasImage: boolean;
  imageUrl: string | null;
  status: string;
  aiStatus: string;
  hasPrivateClues?: boolean;
  clueCount?: number;
  createdAt: string;
}

interface MyReportsResponse {
  lost: MyReportItem[];
  found: MyReportItem[];
}

function getCategoryLabel(id: string): string {
  return ITEM_CATEGORIES.find((c) => c.id === id)?.name ?? id;
}

function getLocationLabel(id: string): string {
  return CAMPUS_LOCATIONS.find((l) => l.id === id)?.name ?? id;
}

export function MyReportsPage() {
  const [data, setData] = useState<MyReportsResponse>({ lost: [], found: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<MyReportsResponse>('/api/reports/mine');
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your reports.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const combined = [...data.lost, ...data.found].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        badge={<Badge tone="indigo">Your Submissions</Badge>}
        title="My Reports"
        description="Track your active lost and found reports, photo status, AI queue status, and protected private clues."
        actions={
          <>
            <Button variant="ghost" size="sm" onClick={() => void loadReports()} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Link to="/report-lost">
              <Button variant="primary" size="sm">
                <FileSearch className="h-4 w-4" />
                Report Lost
              </Button>
            </Link>
            <Link to="/report-found">
              <Button variant="secondary" size="sm">
                <PackagePlus className="h-4 w-4" />
                Report Found
              </Button>
            </Link>
          </>
        }
      />

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs text-rose-200"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <Card className="p-8 text-center text-sm text-slate-400">Loading your reports...</Card>
      ) : combined.length === 0 ? (
        <EmptyState
          icon={<FileSearch className="h-6 w-6" />}
          title="You haven't submitted any reports yet"
          description="Submit a lost or found item report to start proactive AI analysis and ownership-protected matching."
          action={
            <>
              <Link to="/report-lost">
                <Button variant="primary">Report Lost Item</Button>
              </Link>
              <Link to="/report-found">
                <Button variant="secondary">Report Found Item</Button>
              </Link>
            </>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {combined.map((item) => (
            <Card key={`${item.reportType}-${item.id}`} hoverable className="p-5 flex flex-col gap-4">
              <div className="flex items-start gap-4">
                {item.imageUrl ? (
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    className="h-20 w-20 rounded-xl object-cover border border-navy-700 shrink-0"
                  />
                ) : (
                  <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-navy-700 bg-navy-950 text-slate-500 shrink-0 text-xs">
                    No photo
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={item.reportType === 'lost' ? 'indigo' : 'blue'}>
                      {item.reportType === 'lost' ? 'Lost' : 'Found'}
                    </Badge>
                    <Badge tone="neutral">{item.status}</Badge>
                    <Badge tone="amber">AI: {item.aiStatus}</Badge>
                  </div>

                  <h3 className="mt-2 truncate text-base font-semibold text-white">
                    {item.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-400">{item.description}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-navy-800 pt-3 text-xs text-slate-400">
                <div className="flex flex-wrap items-center gap-3">
                  <span>{getCategoryLabel(item.categoryId)}</span>
                  <span>•</span>
                  <span>{getLocationLabel(item.locationId)}</span>
                  {(item.clueCount ?? 0) > 0 && (
                    <Badge tone="emerald">
                      <Lock className="h-3 w-3" />
                      {item.clueCount} private clue{item.clueCount === 1 ? '' : 's'} protected
                    </Badge>
                  )}
                </div>

                <Link
                  to={`/reports/${item.reportType}/${item.id}`}
                  className="inline-flex items-center gap-1 font-medium text-indigo-400 hover:text-indigo-300"
                >
                  Details
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
