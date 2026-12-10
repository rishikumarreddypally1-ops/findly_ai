import type { ReactNode } from 'react';
import { LockKeyhole, Settings2 } from 'lucide-react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useAuth } from '@/features/auth/AuthContext';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { configured, loading, user } = useAuth();
  const location = useLocation();

  if (!configured) {
    return (
      <Card className="mx-auto max-w-xl p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-300">
          <Settings2 className="h-6 w-6" />
        </div>
        <div className="mt-4 flex justify-center">
          <Badge tone="amber">Supabase Environment Required</Badge>
        </div>
        <h2 className="mt-4 text-lg font-semibold text-white">
          Connect your Supabase project to use this feature
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">
          Add <code className="text-slate-200">VITE_SUPABASE_URL</code> and{' '}
          <code className="text-slate-200">VITE_SUPABASE_ANON_KEY</code> (plus server secrets) to{' '}
          <code className="text-slate-200">.env.local</code>, run the SQL migrations in{' '}
          <code className="text-slate-200">supabase/migrations/</code>, and restart the dev server.
        </p>
        <div className="mt-6 flex justify-center">
          <Link to="/">
            <Button variant="secondary">Return to Dashboard</Button>
          </Link>
        </div>
      </Card>
    );
  }

  if (loading) {
    return (
      <Card className="mx-auto max-w-md p-8 text-center">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
          <LockKeyhole className="h-5 w-5 animate-pulse" />
        </div>
        <p className="mt-3 text-sm text-slate-300">Verifying session...</p>
      </Card>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return <>{children}</>;
}
