import { LogIn, LogOut, Menu, Sparkles, UserCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/features/auth/AuthContext';

interface TopBarProps {
  onOpenMenu: () => void;
}

export function TopBar({ onOpenMenu }: TopBarProps) {
  const { configured, user, profile, signOut } = useAuth();

  return (
    <header className="sticky top-0 z-20 border-b border-navy-800/80 bg-navy-950/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3 lg:hidden">
          <button
            type="button"
            onClick={onOpenMenu}
            className="rounded-lg border border-navy-700 bg-navy-900 p-2 text-slate-300 hover:bg-navy-800 hover:text-white"
            aria-label="Open navigation menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <BrandLogo compact showTagline={false} />
        </div>

        <div className="hidden lg:flex items-center gap-2 text-xs text-slate-400">
          <Sparkles className="h-3.5 w-3.5 text-indigo-400" />
          <span>Campus Lost &amp; Found Intelligent Recovery System</span>
        </div>

        <div className="flex items-center gap-2.5">
          {!configured ? (
            <Badge tone="amber">Supabase Env Missing</Badge>
          ) : user ? (
            <>
              <Link
                to="/profile"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-navy-700 bg-navy-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-indigo-500/40"
              >
                <UserCircle2 className="h-3.5 w-3.5 text-indigo-400" />
                <span className="max-w-[160px] truncate">
                  {profile?.fullName ?? user.email}
                </span>
              </Link>
              <Button variant="ghost" size="sm" onClick={() => void signOut()}>
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </Button>
            </>
          ) : (
            <>
              <Link to="/login">
                <Button variant="secondary" size="sm">
                  <LogIn className="h-3.5 w-3.5" />
                  Sign In
                </Button>
              </Link>
              <Link to="/register" className="hidden sm:inline-block">
                <Button variant="primary" size="sm">
                  Register
                </Button>
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
