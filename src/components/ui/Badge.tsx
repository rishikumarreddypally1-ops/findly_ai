import type { ReactNode } from 'react';

type BadgeTone = 'neutral' | 'indigo' | 'blue' | 'emerald' | 'amber' | 'rose';

interface BadgeProps {
  tone?: BadgeTone;
  children: ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: 'bg-navy-800 text-slate-300 border-navy-600/80',
  indigo: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  blue: 'bg-electric-500/15 text-electric-400 border-electric-500/30',
  emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  amber: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  rose: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
};

export function Badge({ tone = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
