import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bell,
  FileSearch,
  PackageCheck,
  PackagePlus,
  Radar,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAuth } from '@/features/auth/AuthContext';
import { AuthStatusBanner } from '@/features/auth/AuthStatusBanner';
import { apiRequest } from '@/lib/apiClient';

const PIPELINE_STEPS = [
  {
    step: '01',
    title: 'AI Item Fingerprint',
    detail:
      'Gemini analyzes uploaded photos and descriptions into structured colors, shape, brand, and uncertainty tags—never inventing unseen traits.',
  },
  {
    step: '02',
    title: 'Proactive Match Radar',
    detail:
      'New reports automatically scan open opposite-side items using weighted deterministic scoring, semantic similarity, and conflict detection.',
  },
  {
    step: '03',
    title: 'Private Verification & Handover',
    detail:
      'Hidden ownership clues are validated server-side before issuing expiring single-use QR/OTP handover tokens.',
  },
];

export function DashboardPage() {
  const navigate = useNavigate();
  const { user, configured } = useAuth();
  const [myReportCount, setMyReportCount] = useState<number>(0);
  const [loadingCount, setLoadingCount] = useState<boolean>(false);

  useEffect(() => {
    if (!configured || !user) {
      setMyReportCount(0);
      return;
    }

    let active = true;
    setLoadingCount(true);
    apiRequest<{ lost: unknown[]; found: unknown[] }>('/api/reports/mine')
      .then((res) => {
        if (active) {
          setMyReportCount(res.lost.length + res.found.length);
        }
      })
      .catch(() => {
        if (active) setMyReportCount(0);
      })
      .finally(() => {
        if (active) setLoadingCount(false);
      });

    return () => {
      active = false;
    };
  }, [configured, user]);

  const summarySlots = [
    {
      label: 'My Submitted Reports',
      value: user ? (loadingCount ? '...' : String(myReportCount)) : '0',
      note: user ? 'Live count from Supabase' : 'Sign in to view your reports',
      icon: FileSearch,
      tone: 'indigo' as const,
    },
    {
      label: 'Match Radar Candidates',
      value: '0',
      note: 'Connects in Stage 5 proactive matching',
      icon: Radar,
      tone: 'blue' as const,
    },
    {
      label: 'Unread Alerts',
      value: '0',
      note: 'Connects in Stage 5 notifications',
      icon: Bell,
      tone: 'neutral' as const,
    },
    {
      label: 'Completed Recoveries',
      value: '0',
      note: 'Connects in Stage 6 verified handovers',
      icon: PackageCheck,
      tone: 'emerald' as const,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        badge={<Badge tone="indigo">Lost it? Let AI find it.</Badge>}
        title="Findly AI Recovery Workspace"
        description="We aren't building a platform where people search for lost items. We're building a platform where AI searches for people who lost items."
        actions={
          <>
            <Button variant="primary" onClick={() => navigate('/report-lost')}>
              <FileSearch className="h-4 w-4" />
              Report Lost Item
            </Button>
            <Button variant="secondary" onClick={() => navigate('/report-found')}>
              <PackagePlus className="h-4 w-4" />
              Report Found Item
            </Button>
          </>
        }
      />

      <AuthStatusBanner />

      <section aria-label="Recovery summary">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {summarySlots.map((slot) => {
            const Icon = slot.icon;
            return (
              <Card key={slot.label} hoverable className="p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                    {slot.label}
                  </span>
                  <div className="rounded-lg bg-navy-800 p-2 text-indigo-400 border border-navy-700">
                    <Icon className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-3 flex items-baseline justify-between">
                  <span className="text-3xl font-bold text-white">{slot.value}</span>
                  <Badge tone={slot.tone}>{user ? 'Live' : 'Auth Required'}</Badge>
                </div>
                <p className="mt-2 text-xs text-slate-400">{slot.note}</p>
              </Card>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <EmptyState
            icon={<Radar className="h-6 w-6" />}
            badge={<Badge tone="blue">Stage 3 Reporting Active</Badge>}
            title={
              myReportCount > 0
                ? `${myReportCount} report${myReportCount === 1 ? '' : 's'} saved securely`
                : 'Submit your first lost or found report'
            }
            description={
              myReportCount > 0
                ? 'Your reports and encrypted clues are saved in Supabase. AI fingerprinting (Stage 4) and automatic Match Radar scoring (Stage 5) will evaluate them next.'
                : 'Sign in and submit a lost or found item report with optional private verification clues and validated photos. Proactive AI matching connects in Stages 4–5.'
            }
            action={
              <>
                <Button variant="secondary" onClick={() => navigate('/my-reports')}>
                  Open My Reports
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <Button variant="outline" onClick={() => navigate('/match-radar')}>
                  Preview Match Radar
                </Button>
              </>
            }
          />
        </div>

        <Card>
          <CardHeader
            title="How Findly AI Works"
            subtitle="End-to-end verified recovery architecture"
            action={<Sparkles className="h-4 w-4 text-indigo-400" />}
          />
          <CardBody className="space-y-4">
            {PIPELINE_STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-xl bg-navy-950/70 border border-navy-800 p-3.5"
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-bold text-indigo-400">{item.step}</span>
                  <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{item.detail}</p>
              </div>
            ))}

            <div className="flex items-center gap-2 rounded-xl bg-indigo-500/10 border border-indigo-500/25 px-3.5 py-2.5 text-xs text-indigo-200">
              <ShieldCheck className="h-4 w-4 text-indigo-400 shrink-0" />
              <span>AI match compatibility is never treated as proof of ownership.</span>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
