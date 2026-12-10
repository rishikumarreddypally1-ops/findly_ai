import { KeyRound, PackageCheck, QrCode, ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';

export function RecoveryPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        badge={<Badge tone="indigo">Stage 6 Implementation</Badge>}
        title="Verification &amp; Recovery"
        description="Server-verified ownership checks, safe campus handover scheduling, expiring single-use QR/OTP tokens, and your Recovery Passport."
      />

      <EmptyState
        icon={<PackageCheck className="h-6 w-6" />}
        badge={<Badge tone="amber">No Active Recoveries</Badge>}
        title="No verification or handover sessions yet"
        description="Once a match moves into verification in Stage 6, this workspace will guide both parties through blind clue checks, campus pickup confirmation, one-time QR/OTP handover, and Recovery Passport history."
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardHeader
            title="Two-Way Blind Checks"
            action={<KeyRound className="h-4 w-4 text-indigo-400" />}
          />
          <CardBody>
            <p className="text-xs leading-relaxed text-slate-400">
              Attempts are capped at 5 tries on the server, and empty-clue matches escalate to
              evidence &amp; admin review rather than auto-passing.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Single-Use QR &amp; OTP"
            action={<QrCode className="h-4 w-4 text-electric-400" />}
          />
          <CardBody>
            <p className="text-xs leading-relaxed text-slate-400">
              Stored only as keyed SHA-256 hashes with expiration and atomic SQL redemption to block
              replay or concurrent double-confirmations.
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Recovery Passport"
            action={<ShieldCheck className="h-4 w-4 text-emerald-400" />}
          />
          <CardBody>
            <p className="text-xs leading-relaxed text-slate-400">
              Records the complete verified lifecycle from report to physical handover without
              exposing private answers.
            </p>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
