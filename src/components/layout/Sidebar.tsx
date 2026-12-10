import {
  Bell,
  FileSearch,
  FolderKanban,
  LayoutDashboard,
  PackageCheck,
  PackagePlus,
  Radar,
  ShieldCheck,
  UserCircle2,
  X,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { PRIMARY_NAV_ITEMS } from '@/config/navigation';

const NAV_ICONS: Record<string, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  'report-lost': FileSearch,
  'report-found': PackagePlus,
  'my-reports': FolderKanban,
  profile: UserCircle2,
  'match-radar': Radar,
  notifications: Bell,
  recovery: PackageCheck,
};

interface SidebarProps {
  mobileOpen: boolean;
  onClose: () => void;
}

export function Sidebar({ mobileOpen, onClose }: SidebarProps) {
  const navContent = (
    <div className="flex h-full flex-col justify-between bg-navy-900/95 border-r border-navy-700/70 px-4 py-5">
      <div>
        <div className="flex items-center justify-between px-2 pb-6 border-b border-navy-800">
          <NavLink to="/" onClick={onClose} className="focus:outline-none">
            <BrandLogo />
          </NavLink>
          <button
            type="button"
            onClick={onClose}
            className="lg:hidden rounded-lg p-1.5 text-slate-400 hover:bg-navy-800 hover:text-white"
            aria-label="Close navigation menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Primary navigation" className="mt-5 space-y-1.5">
          {PRIMARY_NAV_ITEMS.map((item) => {
            const Icon = NAV_ICONS[item.id] ?? LayoutDashboard;
            return (
              <NavLink
                key={item.id}
                to={item.path}
                end={item.path === '/'}
                onClick={onClose}
                className={({ isActive }) =>
                  `group flex items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-gradient-to-r from-indigo-600/25 to-electric-600/15 text-white border border-indigo-500/35 shadow-sm'
                      : 'text-slate-300 hover:bg-navy-800/70 hover:text-white border border-transparent'
                  }`
                }
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 text-indigo-400 shrink-0" />
                  <span>{item.label}</span>
                </span>
                <span className="text-[10px] font-medium text-slate-500 group-hover:text-slate-400">
                  {item.stageTag}
                </span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="rounded-xl bg-navy-950/80 border border-navy-700/70 p-3.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-indigo-300">
          <ShieldCheck className="h-4 w-4 text-indigo-400 shrink-0" />
          <span>Privacy-First Recovery</span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
          Private ownership clues stay isolated on the server and are never exposed in public
          listings or AI prompts.
        </p>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-72">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-navy-950/80 backdrop-blur-sm"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw]">{navContent}</aside>
        </div>
      )}
    </>
  );
}
