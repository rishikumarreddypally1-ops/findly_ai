import { LockKeyhole, LogIn, UserCheck, UserPlus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useAuth } from '@/features/auth/AuthContext';

export function AuthStatusBanner() {
  const { configured, loading, user, profile } = useAuth();

  if (!configured) {
    return (
      <Card className="p-4 sm:p-5 border-amber-500/30 bg-navy-900/75">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 rounded-xl bg-amber-500/15 p-2 text-amber-300 border border-amber-500/30">
              <LockKeyhole className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-white">
                  Supabase Credentials Not Configured Yet
                </h2>
                <Badge tone="amber">Action Needed in .env.local</Badge>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Add <code>VITE_SUPABASE_URL</code>, <code>VITE_SUPABASE_ANON_KEY</code>, and your
                server keys to <code>.env.local</code> and apply{' '}
                <code>supabase/migrations/0001..0007</code> to activate live sign-in, encrypted
                clues, and image uploads.
              </p>
            </div>
          </div>
        </div>
      </Card>
    );
  }

  if (loading) {
    return null;
  }

  if (user) {
    return (
      <Card className="p-4 sm:p-5 border-indigo-500/25 bg-navy-900/75">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 rounded-xl bg-emerald-500/15 p-2 text-emerald-400 border border-emerald-500/30">
              <UserCheck className="h-4 w-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-white">
                  Signed in as {profile?.fullName ?? user.email}
                </h2>
                <Badge tone={profile?.profileComplete ? 'emerald' : 'amber'}>
                  {profile?.profileComplete ? 'Profile Complete' : 'Complete Your Profile'}
                </Badge>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Your session is active. Reports, photos, and private clues are protected by
                Supabase Auth and server-side verification.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/my-reports">
              <Button variant="secondary" size="sm">
                My Reports
              </Button>
            </Link>
            <Link to="/profile">
              <Button variant="outline" size="sm">
                Profile
              </Button>
            </Link>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-4 sm:p-5 border-indigo-500/25 bg-navy-900/75">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded-xl bg-indigo-500/15 p-2 text-indigo-400 border border-indigo-500/30">
            <LockKeyhole className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white">Sign in to report or recover items</h2>
            <p className="mt-1 text-xs text-slate-400">
              Authentication is required so every report, private clue, and recovery step is
              protected and auditable.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/login">
            <Button variant="primary" size="sm">
              <LogIn className="h-3.5 w-3.5" />
              Sign In
            </Button>
          </Link>
          <Link to="/register">
            <Button variant="secondary" size="sm">
              <UserPlus className="h-3.5 w-3.5" />
              Create Account
            </Button>
          </Link>
        </div>
      </div>
    </Card>
  );
}
