import { Bell } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';

export function NotificationsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        badge={<Badge tone="neutral">Stage 5 Implementation</Badge>}
        title="Notifications"
        description="Deduplicated alerts for proactive matches, ownership verification steps, and scheduled item handovers."
      />

      <EmptyState
        icon={<Bell className="h-6 w-6" />}
        badge={<Badge tone="blue">0 Unread Notifications</Badge>}
        title="You're all caught up"
        description="Real in-app notifications backed by Supabase Postgres will appear here when proactive matches, verification updates, or handover events occur."
      />
    </div>
  );
}
