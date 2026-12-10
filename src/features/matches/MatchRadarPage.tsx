import { AlertTriangle, CheckCircle2, HelpCircle, Radar } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';

export function MatchRadarPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        badge={<Badge tone="blue">Stage 5 Implementation</Badge>}
        title="Match Radar"
        description="Ranked, explainable potential connections discovered proactively across unresolved lost and found reports."
      />

      <EmptyState
        icon={<Radar className="h-6 w-6" />}
        badge={<Badge tone="indigo">No Active Matches</Badge>}
        title="Match Radar is standing by"
        description="When matching is connected in Stage 5, every candidate pair will display transparent compatibility scores alongside matched traits, missing details, and detected conflicts."
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardHeader
            title="Matched Traits"
            action={<CheckCircle2 className="h-4 w-4 text-emerald-400" />}
          />
          <CardBody>
            <p className="text-xs leading-relaxed text-slate-400">
              Highlights aligned colors, category, campus zone proximity, time window, and semantic
              description overlap.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Missing Details"
            action={<HelpCircle className="h-4 w-4 text-electric-400" />}
          />
          <CardBody>
            <p className="text-xs leading-relaxed text-slate-400">
              Explicitly separates unobservable traits from mismatches so unclear photos are never
              unfairly penalized.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Conflict Detector"
            action={<AlertTriangle className="h-4 w-4 text-amber-400" />}
          />
          <CardBody>
            <p className="text-xs leading-relaxed text-slate-400">
              Flags contradictory brands, opposing colors, or impossible timelines clearly before
              verification begins.
            </p>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
