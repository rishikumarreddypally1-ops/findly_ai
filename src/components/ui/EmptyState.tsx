import type { ReactNode } from 'react';
import { Card } from './Card';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  badge?: ReactNode;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, badge, action }: EmptyStateProps) {
  return (
    <Card className="p-8 sm:p-10 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-400">
        {icon}
      </div>
      {badge && <div className="mt-4 flex justify-center">{badge}</div>}
      <h3 className="mt-4 text-lg font-semibold text-white">{title}</h3>
      <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-400">
        {description}
      </p>
      {action && <div className="mt-6 flex flex-wrap justify-center gap-3">{action}</div>}
    </Card>
  );
}
